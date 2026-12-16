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

/** 約 1 公里內視為同一點，用來對應景點與結果 */
export function pointKey(point: Point): string {
  return `${point.lat.toFixed(2)},${point.lng.toFixed(2)}`
}

// 查詢時再併成更粗的格點，減少 Open-Meteo 免費額度的用量：
// 天氣模式解析度約 2~11 公里，用 0.05 度（約 5 公里）；空品模式約 45 公里，用 0.25 度。
const WEATHER_GRID = 0.05
const AIR_GRID = 0.25

function snap(point: Point, grid: number): Point {
  return { lat: Math.round(point.lat / grid) * grid, lng: Math.round(point.lng / grid) * grid }
}

function gridKey(point: Point): string {
  return `${point.lat.toFixed(2)},${point.lng.toFixed(2)}`
}

function uniqueGrid(points: Point[], grid: number) {
  const snapped = points.map((point) => snap(point, grid))
  const unique = Array.from(new Map(snapped.map((point) => [gridKey(point), point])).values())
  return { snapped, unique }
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

const STORAGE_KEY = 'holiday-go-where:live-conditions'
const memoryCache = new Map<string, { at: number; result: ConditionsResult }>()

type StoredResult = { at: number; key: string; entries: [string, PlaceConditions][]; weatherOk: boolean; airOk: boolean; fetchedAt: string }

function readStored(key: string): ConditionsResult | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as StoredResult
    if (stored.key !== key || Date.now() - stored.at > CACHE_TTL_MS) return null
    return { byPoint: new Map(stored.entries), weatherOk: stored.weatherOk, airOk: stored.airOk, fetchedAt: stored.fetchedAt }
  } catch {
    return null
  }
}

function writeStored(key: string, result: ConditionsResult) {
  try {
    const stored: StoredResult = { at: Date.now(), key, entries: Array.from(result.byPoint.entries()), weatherOk: result.weatherOk, airOk: result.airOk, fetchedAt: result.fetchedAt }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // 無痕模式或容量滿了就只用記憶體快取
  }
}

async function fetchWithRetry(url: URL, signal?: AbortSignal) {
  try {
    return await fetchJson(url, signal)
  } catch (error) {
    if (signal?.aborted) throw error
    await new Promise((resolve) => setTimeout(resolve, 1500))
    return fetchJson(url, signal)
  }
}

export async function fetchLiveConditions(
  points: Point[],
  window: OutingWindow,
  signal?: AbortSignal,
): Promise<ConditionsResult> {
  const places = Array.from(new Map(points.map((point) => [pointKey(point), point])).values())
  const cacheKey = `${window.dateKey}|${window.startHour}|${places.map(pointKey).sort().join(';')}`
  const cached = memoryCache.get(cacheKey)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result
  const stored = readStored(cacheKey)
  if (stored) {
    memoryCache.set(cacheKey, { at: Date.now(), result: stored })
    return stored
  }

  const weatherGrid = uniqueGrid(places, WEATHER_GRID)
  const airGrid = uniqueGrid(places, AIR_GRID)
  const [weather, air] = await Promise.allSettled([
    fetchWithRetry(buildUrl(FORECAST_URL, weatherGrid.unique, 'precipitation_probability,temperature_2m'), signal),
    fetchWithRetry(buildUrl(AIR_URL, airGrid.unique, 'us_aqi'), signal),
  ])
  const weatherList = weather.status === 'fulfilled' ? asList(weather.value) : []
  const airList = air.status === 'fulfilled' ? asList(air.value) : []
  const weatherByGrid = new Map(weatherGrid.unique.map((point, index) => [gridKey(point), weatherList[index]?.hourly]))
  const airByGrid = new Map(airGrid.unique.map((point, index) => [gridKey(point), airList[index]?.hourly]))

  const byPoint = new Map<string, PlaceConditions>()
  places.forEach((place, index) => {
    const w = weatherByGrid.get(gridKey(weatherGrid.snapped[index]))
    const a = airByGrid.get(gridKey(airGrid.snapped[index]))
    byPoint.set(pointKey(place), {
      rainMax: maxInWindow(w?.time, w?.precipitation_probability, window),
      tempMax: maxInWindow(w?.time, w?.temperature_2m, window),
      aqiMax: maxInWindow(a?.time, a?.us_aqi, window),
    })
  })

  const result: ConditionsResult = {
    byPoint,
    weatherOk: weatherList.length === weatherGrid.unique.length && weatherList.length > 0,
    airOk: airList.length === airGrid.unique.length && airList.length > 0,
    fetchedAt: new Date().toISOString(),
  }
  // 兩邊都成功才快取，失敗的話下次開頁會再試
  if (result.weatherOk && result.airOk) {
    memoryCache.set(cacheKey, { at: Date.now(), result })
    writeStored(cacheKey, result)
  }
  return result
}
