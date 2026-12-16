// 人事行政總處辦公日曆表中「落在平日的放假日」。週末另外判斷。
// 來源：115 年、116 年政府行政機關辦公日曆表（116 年無補班）。
// 過了表上最後一年就只看週末，請每年 6 月總處公布新年度後補上。
const WEEKDAY_DAYS_OFF = new Set<string>([
  // 2026（只列今天之後仍有用的）
  '2026-12-25',
  // 2027
  '2027-01-01',
  '2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10',
  '2027-03-01',
  '2027-04-05', '2027-04-06',
  '2027-04-30',
  '2027-06-09',
  '2027-09-15',
  '2027-09-28',
  '2027-10-11',
  '2027-10-25',
  '2027-12-24',
  '2027-12-31',
])

// 週六補班日（116 年已取消補班，保留結構以便日後補上）
const MAKEUP_WORKDAYS = new Set<string>([])

export const HOLIDAY_TABLE_LAST_YEAR = 2027

/** 以台北時間的 YYYY-MM-DD 表示某一天 */
export function taipeiDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function weekdayOfKey(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function shiftKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const shifted = new Date(Date.UTC(y, m - 1, d + days))
  return shifted.toISOString().slice(0, 10)
}

export function isDayOff(key: string): boolean {
  if (MAKEUP_WORKDAYS.has(key)) return false
  if (WEEKDAY_DAYS_OFF.has(key)) return true
  const weekday = weekdayOfKey(key)
  return weekday === 0 || weekday === 6
}

/** 連續放假的長度（含當天），平日上班日回 0 */
export function dayOffRunLength(key: string): number {
  if (!isDayOff(key)) return 0
  let length = 1
  for (let step = -1; isDayOff(shiftKey(key, step)) && step > -12; step -= 1) length += 1
  for (let step = 1; isDayOff(shiftKey(key, step)) && step < 12; step += 1) length += 1
  return length
}

/** 寒暑假：平日也會比上學期間多人（大略區間） */
export function isSchoolVacation(key: string): boolean {
  const [, m, d] = key.split('-').map(Number)
  if (m === 7 || m === 8) return true
  if (m === 1 && d >= 21) return true
  if (m === 2 && d <= 15) return true
  return false
}

export type DayType = 'long-holiday' | 'day-off' | 'vacation-weekday' | 'weekday'

export function dayTypeOf(key: string): DayType {
  const run = dayOffRunLength(key)
  if (run >= 3) return 'long-holiday'
  if (run > 0) return 'day-off'
  if (isSchoolVacation(key)) return 'vacation-weekday'
  return 'weekday'
}

export function shiftDateKey(key: string, days: number): string {
  return shiftKey(key, days)
}
