import type { Place } from '../data'
import { dayTypeOf, shiftDateKey, taipeiDateKey, type DayType } from './taiwanHolidays'

// 「今天去哪最舒服」：把天氣、人潮推估、空品、距離各自算成 0~1，再加權成 0~100 分。
// 每個分數都能對應一句白話理由，讓爸媽看得懂為什麼推這裡。

export type PlaceConditions = {
  /** 出遊時段內的最高降雨機率（%） */
  rainMax: number | null
  /** 出遊時段內的最高氣溫（°C） */
  tempMax: number | null
  /** 出遊時段內的最高 AQI（美國 EPA 算法，台灣環境部 AQI 也用同一套分級） */
  aqiMax: number | null
}

export type OutingWindow = {
  dateKey: string
  label: '今天' | '明天'
  startHour: number
  endHour: number
}

export type CrowdLevel = '人少' | '普通' | '人多'

export type TodayPick = {
  place: Place
  score: number
  distanceKm: number | null
  crowd: { value: number; label: CrowdLevel }
  conditions: PlaceConditions
  reason: string
  /** 同一句理由重複時可改用的其他說法 */
  reasonOptions: string[]
}

export const WEIGHTS = { weather: 0.35, crowd: 0.3, air: 0.15, distance: 0.2 } as const
export const RAIN_LIKELY = 50

function taipeiHour(now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', hourCycle: 'h23' }).format(now)
  return Number(hour)
}

/** 下午五點前看「今天剩下的時段」，之後改看「明天白天」 */
export function outingWindow(now: Date): OutingWindow {
  const todayKey = taipeiDateKey(now)
  const hour = taipeiHour(now)
  if (hour >= 17) return { dateKey: shiftDateKey(todayKey, 1), label: '明天', startHour: 9, endHour: 18 }
  const startHour = Math.max(hour, 8)
  return { dateKey: todayKey, label: '今天', startHour, endHour: Math.max(18, startHour + 3) }
}

const CATEGORY_POPULARITY: Record<string, number> = {
  親子樂園: 0.85,
  動物萌友: 0.85,
  百貨商場: 0.8,
  本週活動: 0.75,
  探索學習: 0.65,
  交通迷: 0.6,
  農場體驗: 0.6,
  假日散步: 0.6,
  藝文美感: 0.5,
  自然放電: 0.45,
}

const HOT_SPOT_KEYWORDS = /動物園|樂園|遊樂|水族館|夜市|老街|科學館|科教館|博物館|兒童新樂園|101/

/** 0~1：這個地方本來就熱門的程度（依類型與名稱推估，不是即時人數） */
export function popularityOf(place: Place): number {
  const base = CATEGORY_POPULARITY[place.category] ?? 0.55
  const boost = HOT_SPOT_KEYWORDS.test(place.name) ? 0.15 : 0
  return Math.min(1, base + boost)
}

const DAY_FACTOR: Record<DayType, number> = {
  'long-holiday': 1,
  'day-off': 0.85,
  'vacation-weekday': 0.55,
  weekday: 0.35,
}

/** 1 = 完全在室內、下雨無妨；0 = 純戶外 */
export function shelterOf(place: Place): number {
  if (place.setting === '室內' || place.rainyDay === true) return 1
  if (place.setting === '室內外') return 0.5
  return 0
}

export function estimateCrowd(place: Place, dayType: DayType, rainMax: number | null) {
  const rainLikely = rainMax !== null && rainMax >= RAIN_LIKELY
  const shelter = shelterOf(place)
  // 下雨天大家都往室內跑，戶外反而變空
  const surge = rainLikely ? (shelter >= 1 ? 0.12 : shelter === 0 ? -0.15 : 0) : 0
  const value = Math.min(1, Math.max(0, DAY_FACTOR[dayType] * popularityOf(place) + surge))
  const label: CrowdLevel = value < 0.35 ? '人少' : value < 0.6 ? '普通' : '人多'
  return { value, label }
}

function weatherScore(shelter: number, conditions: PlaceConditions) {
  const { rainMax, tempMax } = conditions
  const hot = tempMax !== null && tempMax >= 33
  const outdoor = rainMax === null ? 0.65 : (1 - rainMax / 100) * (hot ? 0.75 : 1)
  const indoor = Math.min(1, 0.85 + (rainMax !== null && rainMax >= RAIN_LIKELY ? 0.1 : 0) + (hot ? 0.05 : 0))
  return shelter * indoor + (1 - shelter) * outdoor
}

function airScore(shelter: number, aqi: number | null) {
  if (aqi === null) return 0.8
  const base = aqi <= 50 ? 1 : aqi <= 100 ? 0.8 : aqi <= 150 ? 0.45 : 0.15
  // 室內只吃到一部分影響
  return 1 - (1 - base) * (1 - shelter * 0.6)
}

export function aqiLabel(aqi: number): string {
  if (aqi <= 50) return '良好'
  if (aqi <= 100) return '普通'
  if (aqi <= 150) return '對敏感族群不健康'
  return '不健康'
}

function placeFlavor(place: Place): string {
  const highlight = place.highlights?.find((item) => item && item !== '雨天備案')
  if (highlight) return `主打${highlight}`
  return `${place.setting}・${place.duration}行程`
}

function buildReasons(
  place: Place,
  window: OutingWindow,
  dayType: DayType,
  crowd: CrowdLevel,
  conditions: PlaceConditions,
): string[] {
  const shelter = shelterOf(place)
  const { rainMax, aqiMax, tempMax } = conditions
  const parts: string[] = []
  if (rainMax !== null && rainMax >= RAIN_LIKELY && shelter >= 1) {
    parts.push(`${window.label}降雨機率 ${rainMax}%，這裡在室內，下雨也好玩`)
  } else if (rainMax !== null && rainMax < 30 && shelter < 1) {
    parts.push(`${window.label}降雨機率只有 ${rainMax}%，適合到戶外放電`)
  } else if (tempMax !== null && tempMax >= 33 && shelter >= 1) {
    parts.push(`${window.label}最高 ${Math.round(tempMax)}°C，室內比較舒服`)
  }
  if (aqiMax !== null && aqiMax > 100 && shelter >= 1) {
    parts.push('空氣品質不太好，待在室內比較安心')
  }
  if (crowd === '人少') {
    parts.push(dayType === 'weekday' ? '平日去，人通常比較少' : '這類地方通常不太擠')
  } else if (crowd === '人多' && dayType === 'long-holiday') {
    parts.push('連假人多，建議早點出門')
  }
  const flavor = placeFlavor(place)
  if (!parts.length) return [`${flavor}，${window.label}去剛剛好`]
  const options = [
    parts.slice(0, 2).join('，'),
    `${parts[0]}，${flavor}`,
    `${flavor}，${parts[parts.length - 1]}`,
  ]
  return Array.from(new Set(options))
}

export function scoreTodayPick(
  place: Place,
  conditions: PlaceConditions,
  context: { window: OutingWindow; distanceKm: number | null; maxKm: number },
): TodayPick {
  const dayType = dayTypeOf(context.window.dateKey)
  const shelter = shelterOf(place)
  const crowd = estimateCrowd(place, dayType, conditions.rainMax)
  const reasons = buildReasons(place, context.window, dayType, crowd.label, conditions)
  const distance = context.distanceKm === null ? 0.6 : Math.max(0, 1 - context.distanceKm / context.maxKm)
  const total =
    WEIGHTS.weather * weatherScore(shelter, conditions) +
    WEIGHTS.crowd * (1 - crowd.value) +
    WEIGHTS.air * airScore(shelter, conditions.aqiMax) +
    WEIGHTS.distance * distance
  return {
    place,
    score: Math.round(total * 100),
    distanceKm: context.distanceKm,
    crowd,
    conditions,
    reason: reasons[0],
    reasonOptions: reasons,
  }
}

/** 今天適合當候選的景點：不含餐廳、只留在出遊那天有辦的活動 */
export function isTodayCandidate(place: Place, dateKey: string): boolean {
  if (place.placeType === '餐飲') return false
  if (place.placeType === '活動' || place.eventStart || place.eventEnd) {
    const start = place.eventStart?.slice(0, 10)
    const end = place.eventEnd?.slice(0, 10)
    if (start && start > dateKey) return false
    if (end && end < dateKey) return false
  }
  return true
}

export function rankTodayPicks(picks: TodayPick[], limit = 3): TodayPick[] {
  const used = new Set<string>()
  return [...picks]
    .sort((first, second) => second.score - first.score || (first.distanceKm ?? 0) - (second.distanceKm ?? 0))
    .slice(0, limit)
    .map((pick) => {
      // 前幾名理由常常一樣（同一場雨、同一個平日），換一句不重複的說法
      const reason = pick.reasonOptions.find((option) => !used.has(option)) ?? pick.reason
      used.add(reason)
      return { ...pick, reason }
    })
}

export function dayTypeText(dateKey: string): string {
  const type = dayTypeOf(dateKey)
  if (type === 'long-holiday') return '連假'
  if (type === 'day-off') return '假日'
  if (type === 'vacation-weekday') return '寒暑假平日'
  return '平日'
}

export function distanceKm(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const toRadians = (value: number) => value * Math.PI / 180
  const latDelta = toRadians(to.lat - from.lat)
  const lngDelta = toRadians(to.lng - from.lng)
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(lngDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
