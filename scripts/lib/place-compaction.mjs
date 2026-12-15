// 發佈到 public/data 的景點檔，去掉可以從名稱和地址重建的欄位，讓手機少下載約兩成。
// src/generated 仍保留完整資料；前端用 src/lib/placeCompaction.ts 的 expandPlace 還原。
// 只有和標準格式完全相同的欄位才會被省略，其他原樣保留，所以還原後與原資料一模一樣。

export const BLOG_SOURCE = 'blog'
export const INSTAGRAM_SOURCE = 'ig'

export const mapsUrlFor = (place) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} ${place.address}`)}`
export const blogUrlFor = (place) =>
  `https://www.google.com/search?q=${encodeURIComponent(`${place.name} 親子 部落格`)}`
export const instagramUrlFor = (place) =>
  `https://www.instagram.com/explore/tags/${encodeURIComponent(place.name.replace(/\s+/g, ''))}/`

export function compactPlace(place) {
  const compact = { ...place }
  if (compact.mapsUrl === mapsUrlFor(place)) delete compact.mapsUrl
  if (Array.isArray(compact.sources)) {
    compact.sources = compact.sources.map((source) => {
      if (source?.type === '部落格' && source.label === '搜尋親子遊記' && source.url === blogUrlFor(place)) return BLOG_SOURCE
      if (source?.type === 'Instagram' && source.label === `查看 #${place.name}` && source.url === instagramUrlFor(place)) {
        return INSTAGRAM_SOURCE
      }
      return source
    })
  }
  return compact
}

// 一筆一行：比縮排格式小，git diff 仍然逐筆可讀。
export function serializePlaces(places) {
  return `[\n${places.map((place) => JSON.stringify(compactPlace(place))).join(',\n')}\n]\n`
}
