import type { OutingWindow, PlaceConditions } from './todayPick'

// 即時（預報）天氣與空品：Open-Meteo，免金鑰、可從瀏覽器直接抓、一次查多個座標。
// 天氣：各國氣象模式整合；空品：歐盟 CAMS 全球模式（約 45 公里網格，是模型估計，不是測站實測）。

type Point = { lat: number; lng: number }

type HourlyPayload = {
  hourly?: {
    time?: string[]
    precipitation_probability?: Array<number | null>
    temperature_2m?: Array<number | null>
    us_aqi?: Array<number | null>
  }
}

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const CACHE_TTL_MS = 30 * 60 * 1000

/** 約 1 公里內視為同一點，減少重複查詢 */
export function pointKey(point: Point): string {
  return `${point.lat.toFixed(2)},${point.lng.toFixed(2)}`
}

function asList(payload: unknown): HourlyPayload[] {
  if (Array.isArray(payload)) return payload as HourlyPayload[]
  return payload ? [payload as HourlyPayload] : []
}

/** 出遊時段內某個欄位的最大值；Open-Meteo 時間是台北當地時間 YYYY-MM-DDTHH:MM */
export function maxInWindow(
  times: string[] | undefined,
  values: Array<number | null> | undefined,
  window: OutingWindow,
): number | null {
  if (!times || !values) return null
  let max: number | null = null
  for (let index = 0; index < times.length; index += 1) {
    const time = times[index]
    if (!time || time.slice(0, 10) !== window.dateKey) continue
    const hour = Number(time.slice(11, 13))
    if (hour < window.startHour || hour >= window.endHour) continue
    const value = values[index]
    if (value === null || value === undefined || Number.isNaN(Number(value))) continue
    if (max === null || Number(value) > max) max = Number(value)
  }
  return max === null ? null : Math.round(max)
}

async function fetchJson(url: URL, signal?: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`${url.hostname} ${response.status}`)
  return response.json() as Promise<unknown>
}

function buildUrl(base: string, points: Point[], hourly: string) {
  const url = new URL(base)
  url.searchParams.set('latitude', points.map((point) => point.lat.toFixed(2)).join(','))
  url.searchParams.set('longitude', points.map((point) => point.lng.toFixed(2)).join(','))
  url.searchParams.set('hourly', hourly)
  url.searchParams.set('timezone', 'Asia/Taipei')
  url.searchParams.set('forecast_days', '2')
  return url
}

export type ConditionsResult = {
  byPoint: Map<string, PlaceConditions>
  weatherOk: boolean
  airOk: boolean
  fetchedAt: string
}

const cache = new Map<string, { at: number; result: ConditionsResult }>()

export async function fetchLiveConditions(
  points: Point[],
  window: OutingWindow,
  signal?: AbortSignal,
): Promise<ConditionsResult> {
  const unique = Array.from(new Map(points.map((point) => [pointKey(point), point])).values())
  const cacheKey = `${window.dateKey}|${window.startHour}|${unique.map(pointKey).sort().join(';')}`
  const cached = cache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result

  const [weather, air] = await Promise.allSettled([
    fetchJson(buildUrl(FORECAST_URL, unique, 'precipitation_probability,temperature_2m'), signal),
    fetchJson(buildUrl(AIR_URL, unique, 'us_aqi'), signal),
  ])
  const weatherList = weather.status === 'fulfilled' ? asList(weather.value) : []
  const airList = air.status === 'fulfilled' ? asList(air.value) : []

  const byPoint = new Map<string, PlaceConditions>()
  unique.forEach((point, index) => {
    const w = weatherList[index]?.hourly
    const a = airList[index]?.hourly
    byPoint.set(pointKey(point), {
      rainMax: maxInWindow(w?.time, w?.precipitation_probability, window),
      tempMax: maxInWindow(w?.time, w?.temperature_2m, window),
      aqiMax: maxInWindow(a?.time, a?.us_aqi, window),
    })
  })

  const result: ConditionsResult = {
    byPoint,
    weatherOk: weatherList.length === unique.length,
    airOk: airList.length === unique.length,
    fetchedAt: new Date().toISOString(),
  }
  if (result.weatherOk || result.airOk) cache.set(cacheKey, { at: Date.now(), result })
  return result
}
