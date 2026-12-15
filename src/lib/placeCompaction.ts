import type { Place } from '../data'

// 對應 scripts/lib/place-compaction.mjs：發佈的景點檔省略了可重建的欄位，這裡還原。
// 舊格式（欄位都在）原樣通過，所以快取裡的舊資料也能用。

type PublishedSource = Place['sources'][number] | 'blog' | 'ig'
export type PublishedPlace = Omit<Place, 'mapsUrl' | 'sources'> & {
  mapsUrl?: string
  sources?: PublishedSource[]
}

const mapsUrlFor = (place: PublishedPlace) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name} ${place.address}`)}`

function expandSource(place: PublishedPlace, source: PublishedSource): Place['sources'][number] {
  if (source === 'blog') {
    return {
      type: '部落格',
      label: '搜尋親子遊記',
      url: `https://www.google.com/search?q=${encodeURIComponent(`${place.name} 親子 部落格`)}`,
    }
  }
  if (source === 'ig') {
    return {
      type: 'Instagram',
      label: `查看 #${place.name}`,
      url: `https://www.instagram.com/explore/tags/${encodeURIComponent(place.name.replace(/\s+/g, ''))}/`,
    }
  }
  return source
}

export function expandPlace(place: PublishedPlace): Place {
  const needsMaps = typeof place.mapsUrl !== 'string'
  const needsSources = place.sources?.some((source) => typeof source === 'string') ?? false
  if (!needsMaps && !needsSources) return place as Place
  return {
    ...place,
    mapsUrl: needsMaps ? mapsUrlFor(place) : (place.mapsUrl as string),
    sources: (place.sources ?? []).map((source) => expandSource(place, source)),
  }
}

export function expandPlaces(places: PublishedPlace[]): Place[] {
  return places.map(expandPlace)
}
