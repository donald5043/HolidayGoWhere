import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchLiveConditions, pointKey } from './liveConditions'
import type { OutingWindow } from './todayPick'

const window: OutingWindow = { dateKey: '2027-01-09', label: '今天', startHour: 9, endHour: 18 }

function hourly(field: string, value: number) {
  return { hourly: { time: ['2027-01-09T10:00', '2027-01-09T20:00'], [field]: [value, 99] } }
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchLiveConditions', () => {
  it('相近景點併成同一格查詢，結果對回每個景點', async () => {
    const calls: URL[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: URL) => {
      calls.push(input)
      const count = input.searchParams.get('latitude')!.split(',').length
      const isAir = input.hostname.startsWith('air-quality')
      const body = Array.from({ length: count }, (_, index) =>
        isAir ? hourly('us_aqi', 40 + index) : { hourly: { ...hourly('precipitation_probability', 20 + index).hourly, temperature_2m: [25, 20] } },
      )
      return new Response(JSON.stringify(count === 1 ? body[0] : body))
    }))

    const taipeiA = { lat: 25.031, lng: 121.501 }
    const taipeiB = { lat: 25.033, lng: 121.503 } // 同一個 5 公里格
    const kaohsiung = { lat: 22.62, lng: 120.3 }
    const result = await fetchLiveConditions([taipeiA, taipeiB, kaohsiung], window)

    expect(calls[0].searchParams.get('latitude')!.split(',')).toHaveLength(2)
    expect(result.weatherOk).toBe(true)
    expect(result.airOk).toBe(true)
    expect(result.byPoint.get(pointKey(taipeiA))).toEqual({ rainMax: 20, tempMax: 25, aqiMax: 40 })
    expect(result.byPoint.get(pointKey(taipeiB))?.rainMax).toBe(20)
    expect(result.byPoint.get(pointKey(kaohsiung))).toEqual({ rainMax: 21, tempMax: 25, aqiMax: 41 })
  })

  it('天氣抓不到時仍回傳空品', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: URL) => {
      if (!input.hostname.startsWith('air-quality')) return new Response('busy', { status: 429 })
      return new Response(JSON.stringify(hourly('us_aqi', 120)))
    }))
    const result = await fetchLiveConditions([{ lat: 24.15, lng: 120.67 }], window)
    expect(result.weatherOk).toBe(false)
    expect(result.airOk).toBe(true)
    expect(result.byPoint.get(pointKey({ lat: 24.15, lng: 120.67 }))).toEqual({ rainMax: null, tempMax: null, aqiMax: 120 })
  }, 10000)
})
