import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compactPlace, serializePlaces } from '../../scripts/lib/place-compaction.mjs'
import type { Place } from '../data'
import { expandPlace, expandPlaces, type PublishedPlace } from './placeCompaction'

const generated = join(__dirname, '..', 'generated')

describe('place compaction', () => {
  it('restores every generated place exactly', () => {
    const files = readdirSync(generated).filter((name) => /^(places|restaurants)-.*\.json$/.test(name))
    expect(files.length).toBeGreaterThan(5)
    for (const file of files) {
      const places = JSON.parse(readFileSync(join(generated, file), 'utf8')) as Place[]
      const published = JSON.parse(serializePlaces(places)) as PublishedPlace[]
      expect(expandPlaces(published)).toEqual(places)
    }
  })

  it('drops only fields that match the standard links', () => {
    const place = {
      name: '測試 公園',
      address: '臺北市',
      mapsUrl: 'https://example.com/custom-map',
      sources: [
        { type: '部落格', label: '搜尋親子遊記', url: 'https://www.google.com/search?q=%E6%B8%AC%E8%A9%A6%20%E5%85%AC%E5%9C%92%20%E8%A6%AA%E5%AD%90%20%E9%83%A8%E8%90%BD%E6%A0%BC' },
        { type: 'Instagram', label: '查看 #測試 公園', url: 'https://www.instagram.com/explore/tags/%E6%B8%AC%E8%A9%A6%E5%85%AC%E5%9C%92/' },
        { type: '官方網站', label: '官網', url: 'https://example.com' },
      ],
    }
    const compact = compactPlace(place)
    expect(compact.mapsUrl).toBe('https://example.com/custom-map')
    expect(compact.sources).toEqual(['blog', 'ig', place.sources[2]])
    expect(expandPlace(compact as unknown as PublishedPlace)).toEqual(place)
  })

  it('passes old-format places through unchanged', () => {
    const place = { name: 'A', address: 'B', mapsUrl: 'x', sources: [] } as unknown as PublishedPlace
    expect(expandPlace(place)).toBe(place)
  })
})
