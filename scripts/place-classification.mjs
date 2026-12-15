/**
 * Category, indoor/outdoor setting and visit length for a place.
 *
 * The place name is checked before the long description. Descriptions of
 * large outdoor areas mention visitor centres, exhibition halls, butterflies
 * or night tours, and matching those words alone tagged forest recreation
 * areas as indoor rainy-day backups, as "動物萌友", or as evening outings.
 */

export const categoryRules = [
  ['動物萌友', /動物園|水族館|海生館|昆蟲|蝴蝶|牧場/],
  ['親子樂園', /親子|兒童|幼兒|童玩|遊戲場|共融|遊樂園|樂園/],
  ['探索學習', /科學館|博物館|探索館|天文|教育館|展示館/],
  ['農場體驗', /觀光工廠|休閒農場|農場|果園|採果|DIY|手作/],
  ['藝文美感', /美術館|藝術|文化館|故事館|圖書館|閱讀館/],
  ['自然放電', /公園|森林|步道|瀑布|濕地|植物園|海灘|沙灘|湖/],
  ['交通迷', /鐵道|火車|車站|航空|飛機|船舶/],
]

// A forest recreation area is an outdoor nature outing whatever its description lists.
const naturalAreaName = /森林遊樂區|森林園區|國家公園|自然保護區/

const indoorPattern = /室內|館|中心|工廠|圖書館|書屋|展覽|展場/
const outdoorPattern = /戶外|公園|森林|步道|瀑布|濕地|植物園|農場|牧場|海灘|沙灘|湖|河濱|遊樂區/

// In a description, insects, butterflies or a pasture are usually one sight along a trail,
// so only a zoo or an aquarium there makes a place "動物萌友".
const descriptionRules = categoryRules.map(([category, pattern]) =>
  [category, category === '動物萌友' ? /動物園|水族館|海生館/ : pattern])

function ruleFor(text, rules = categoryRules) {
  return rules.find(([, pattern]) => pattern.test(text))?.[0]
}

export function categoryFor(name, text) {
  if (naturalAreaName.test(name)) return '自然放電'
  const fromName = ruleFor(name)
  const fromText = ruleFor(text, descriptionRules)
  // A park named only as a park keeps "親子樂園" when its description shows a playground.
  if (fromName === '自然放電') return fromText === '親子樂園' ? fromText : fromName
  return fromName || fromText || '假日散步'
}

function settingFrom(indoor, outdoor) {
  if (indoor && outdoor) return '室內外'
  return indoor ? '室內' : '室外'
}

export function settingFor(name, text) {
  const nameIndoor = indoorPattern.test(name)
  const nameOutdoor = outdoorPattern.test(name)
  if (nameIndoor || nameOutdoor) return settingFrom(nameIndoor, nameOutdoor)
  return settingFrom(indoorPattern.test(text), outdoorPattern.test(text))
}

// Malls and indoor play spots are rainy-day backups even when their description reads outdoor.
const rainyTextPattern = /百貨|購物中心|商場|室內遊戲/

/**
 * Whether a place works as a rainy-day backup. A place named as a park, trail or other
 * outdoor spot stays outdoor even when its description mentions a nearby mall or market,
 * so only its name or its indoor setting can make it a backup.
 */
export function rainyDayFor(name, text, setting) {
  if (setting !== '室外') return true
  if (outdoorPattern.test(name) && !indoorPattern.test(name)) return false
  return rainyTextPattern.test(text)
}

export function durationFor(visitMinutes, name, text) {
  const minutes = Number(visitMinutes)
  if (Number.isFinite(minutes) && minutes >= 300) return '一日'
  if (/夜市|夜間|夜景|燈會|星空/.test(name)) return '晚上'
  if (/國家森林遊樂區|遊樂園|動物園|海生館|大型園區/.test(text)) return '一日'
  // "夜間觀察" and similar tours are one activity of a daytime place, so only clearly evening outings count here.
  if (/夜景|燈會/.test(text)) return '晚上'
  return '半日'
}
