import { describe, expect, it } from 'vitest'
import type { Place } from '../data'
import { dayOffRunLength, dayTypeOf, isDayOff, taipeiDateKey } from './taiwanHolidays'
import { maxInWindow } from './liveConditions'
import {
  estimateCrowd,
  isTodayCandidate,
  outingWindow,
  rankTodayPicks,
  scoreTodayPick,
  type OutingWindow,
} from './todayPick'

function place(id: string, overrides: Partial<Place> = {}): Place {
  return {
    id,
    name: id,
    region: '北部',
    city: '臺北市',
    district: '中正區',
    ageMin: 3,
    ageMax: 12,
    setting: '室外',
    duration: '半日',
    category: '自然放電',
    rating: null,
    reviews: 0,
    priceLabel: '免費',
    address: '',
    hours: '',
    lat: 25.03,
    lng: 121.5,
    image: '',
    accent: '',
    description: '',
    highlights: [],
    facilities: [],
    mapsUrl: '',
    sources: [],
    dataSource: '',
    sourceId: '',
    qualityScore: 0,
    updatedAt: '',
    ...overrides,
  }
}

const saturday: OutingWindow = { dateKey: '2027-01-09', label: '今天', startHour: 9, endHour: 18 }

describe('taiwanHolidays', () => {
  it('台北時間換日', () => {
    expect(taipeiDateKey(new Date('2026-12-16T17:00:00Z'))).toBe('2026-12-17')
  })

  it('週末與國定假日', () => {
    expect(isDayOff('2026-12-19')).toBe(true) // 週六
    expect(isDayOff('2026-12-16')).toBe(false) // 週三
    expect(isDayOff('2026-12-25')).toBe(true) // 行憲紀念日（週五）
    expect(isDayOff('2027-06-09')).toBe(true) // 端午
  })

  it('連假長度', () => {
    expect(dayOffRunLength('2026-12-26')).toBe(3) // 12/25–12/27
    expect(dayOffRunLength('2027-02-06')).toBe(7) // 春節 2/4–2/10
    expect(dayOffRunLength('2026-12-16')).toBe(0)
    expect(dayTypeOf('2027-01-09')).toBe('day-off')
    expect(dayTypeOf('2027-02-07')).toBe('long-holiday')
    expect(dayTypeOf('2027-07-14')).toBe('vacation-weekday')
    expect(dayTypeOf('2026-12-16')).toBe('weekday')
  })
})

describe('outingWindow', () => {
  it('下午五點前看今天剩下的時段', () => {
    const window = outingWindow(new Date('2026-12-16T05:00:00Z')) // 台北 13:00
    expect(window).toEqual({ dateKey: '2026-12-16', label: '今天', startHour: 13, endHour: 18 })
  })

  it('晚上改看明天白天', () => {
    const window = outingWindow(new Date('2026-12-16T11:00:00Z')) // 台北 19:00
    expect(window).toEqual({ dateKey: '2026-12-17', label: '明天', startHour: 9, endHour: 18 })
  })
})

describe('maxInWindow', () => {
  it('只取出遊那天、那幾個小時的最大值', () => {
    const times = ['2027-01-09T08:00', '2027-01-09T10:00', '2027-01-09T19:00', '2027-01-10T10:00']
    expect(maxInWindow(times, [90, 30, 80, 100], saturday)).toBe(30)
    expect(maxInWindow(times, [null, null, 10, 10], saturday)).toBeNull()
  })
})

describe('scoreTodayPick', () => {
  const outdoor = place('outdoor', { setting: '室外', category: '自然放電' })
  const indoor = place('indoor', { setting: '室內', category: '百貨商場', rainyDay: true })

  it('會下雨時室內勝出', () => {
    const rainy = { rainMax: 80, tempMax: 22, aqiMax: 40 }
    const picks = rankTodayPicks([
      scoreTodayPick(outdoor, rainy, { window: saturday, distanceKm: 5, maxKm: 40 }),
      scoreTodayPick(indoor, rainy, { window: saturday, distanceKm: 5, maxKm: 40 }),
    ])
    expect(picks[0].place.id).toBe('indoor')
    expect(picks[0].reason).toContain('降雨機率 80%')
  })

  it('好天氣時戶外勝出', () => {
    const sunny = { rainMax: 10, tempMax: 24, aqiMax: 30 }
    const picks = rankTodayPicks([
      scoreTodayPick(outdoor, sunny, { window: saturday, distanceKm: 5, maxKm: 40 }),
      scoreTodayPick(indoor, sunny, { window: saturday, distanceKm: 5, maxKm: 40 }),
    ])
    expect(picks[0].place.id).toBe('outdoor')
    expect(picks[0].reason).toContain('降雨機率只有 10%')
  })

  it('空品差時戶外扣分', () => {
    const clean = scoreTodayPick(outdoor, { rainMax: 10, tempMax: 24, aqiMax: 30 }, { window: saturday, distanceKm: 5, maxKm: 40 })
    const dirty = scoreTodayPick(outdoor, { rainMax: 10, tempMax: 24, aqiMax: 160 }, { window: saturday, distanceKm: 5, maxKm: 40 })
    expect(dirty.score).toBeLessThan(clean.score)
  })

  it('前幾名的理由不重複', () => {
    const rainy = { rainMax: 70, tempMax: 22, aqiMax: 40 }
    const museumA = place('a', { setting: '室內', category: '藝文美感', highlights: ['特展'] })
    const museumB = place('b', { setting: '室內', category: '藝文美感', highlights: ['科學實驗'] })
    const picks = rankTodayPicks([
      scoreTodayPick(museumA, rainy, { window: saturday, distanceKm: 3, maxKm: 40 }),
      scoreTodayPick(museumB, rainy, { window: saturday, distanceKm: 4, maxKm: 40 }),
    ])
    expect(picks[0].reason).not.toBe(picks[1].reason)
    expect(picks[1].reason).toContain('科學實驗')
  })

  it('沒有天氣資料仍能排序', () => {
    const pick = scoreTodayPick(outdoor, { rainMax: null, tempMax: null, aqiMax: null }, { window: saturday, distanceKm: null, maxKm: 40 })
    expect(pick.score).toBeGreaterThan(0)
    expect(pick.reason.length).toBeGreaterThan(0)
  })
})

describe('estimateCrowd', () => {
  const zoo = place('zoo', { name: '臺北市立動物園', category: '動物萌友' })
  const trail = place('trail', { name: '某某步道', category: '自然放電' })

  it('連假熱門景點人多，平日步道人少', () => {
    expect(estimateCrowd(zoo, 'long-holiday', 10).label).toBe('人多')
    expect(estimateCrowd(trail, 'weekday', 10).label).toBe('人少')
  })

  it('下雨時人潮往室內移', () => {
    const mall = place('mall', { setting: '室內', category: '百貨商場' })
    expect(estimateCrowd(mall, 'day-off', 80).value).toBeGreaterThan(estimateCrowd(mall, 'day-off', 10).value)
    expect(estimateCrowd(trail, 'day-off', 80).value).toBeLessThan(estimateCrowd(trail, 'day-off', 10).value)
  })
})

describe('isTodayCandidate', () => {
  it('排除餐廳與不在當天的活動', () => {
    expect(isTodayCandidate(place('food', { placeType: '餐飲' }), '2027-01-09')).toBe(false)
    expect(isTodayCandidate(place('old', { placeType: '活動', eventEnd: '2027-01-01' }), '2027-01-09')).toBe(false)
    expect(isTodayCandidate(place('future', { placeType: '活動', eventStart: '2027-02-01' }), '2027-01-09')).toBe(false)
    expect(isTodayCandidate(place('on', { placeType: '活動', eventStart: '2027-01-01', eventEnd: '2027-01-31' }), '2027-01-09')).toBe(true)
    expect(isTodayCandidate(place('park'), '2027-01-09')).toBe(true)
  })
})
