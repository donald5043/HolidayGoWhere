import type { Place, WeatherSummary } from '../data'

function stableIndex(id: string, length: number) {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0
  return length ? hash % length : 0
}

// 依景點自己的資料組出推薦理由，避免每張卡都是同一句
export function reasonCandidates(place: Place, weather: WeatherSummary | null) {
  const amenities = place.familyAmenities
  const reasons: string[] = []
  if (amenities?.nursingRoom === 'confirmed') reasons.push('Q媽加分：有哺集乳室，餵奶換尿布比較從容。')
  if (amenities?.diaperTable === 'confirmed' && amenities?.nursingRoom !== 'confirmed') reasons.push('Q媽加分：有尿布台，帶小小孩出門少一點手忙腳亂。')
  if (amenities?.strollerFriendly === 'confirmed') reasons.push('Q媽加分：推車友善，不用一路扛著推車上下樓梯。')
  if (amenities?.parking === 'confirmed') reasons.push('Q媽加分：停車資訊較明確，臨時出門比較不用賭運氣。')
  if (place.ageMin <= 2) reasons.push('Q寶視角：年齡門檻友善，小小孩也比較容易跟上節奏。')
  const highlight = place.highlights?.find((item) => item && item !== '雨天備案')
  if (highlight) reasons.push(`Q胖推薦：主打「${highlight}」，${place.duration === '半日' ? '半天就能玩得盡興' : place.duration === '一日' ? '適合排一整天慢慢玩' : '適合傍晚後出門'}。`)
  if (place.setting === '室內') reasons.push('室內為主，曬太陽或下小雨都不怕。')

  const rotated = reasons.length
    ? [...reasons.slice(stableIndex(place.id, reasons.length)), ...reasons.slice(0, stableIndex(place.id, reasons.length))]
    : ['適合想要半日出門、不要把爸媽體力一次燒光的家庭。']
  if (weather && weather.precipitationProbability >= 45 && place.rainyDay) {
    rotated.unshift('Q胖覺得今天雨勢不穩，這裡比較適合作為不狼狽的親子備案。')
  }
  return rotated
}

export function reasonFor(place: Place, weather: WeatherSummary | null, avoid: ReadonlySet<string> = new Set()) {
  const candidates = reasonCandidates(place, weather)
  return candidates.find((reason) => !avoid.has(reason)) ?? candidates[0]
}
