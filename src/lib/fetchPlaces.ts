import type { Place } from '../data'
import { fetchPublicJson } from './fetchPublicJson'
import { expandPlaces, type PublishedPlace } from './placeCompaction'

export async function fetchPlaces(path: string, init?: RequestInit): Promise<Place[]> {
  return expandPlaces(await fetchPublicJson<PublishedPlace[]>(path, init))
}
