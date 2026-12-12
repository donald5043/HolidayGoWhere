import { describe, expect, it } from 'vitest'
import type { FamilyAmenities, Place, WeatherSummary } from '../data'
import { reasonCandidates, reasonFor } from './recommendationReason'

const unknownAmenities: FamilyAmenities = {
  accessibility: 'notListed',
  ramp: 'notListed',
  nursingRoom: 'notListed',
  diaperTable: 'notListed',
  familyRestroom: 'notListed',
  parking: 'notListed',
  strollerFriendly: 'notListed',
  parkingInfo: '',
}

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
    category: '公園',
    rating: null,
    reviews: 0,
    priceLabel: '免費',
    address: '',
    hours: '',
    lat: 25,
    lng: 121.5,
    image: '',
    accent: '#000',
    description: '',
    highlights: [],
    facilities: [],
    mapsUrl: '',
    sources: [],
    dataSource: 'test',
    sourceId: id,
    qualityScore: 80,
    updatedAt: '2026-12-01T00:00:00.000Z',
    familyAmenities: { ...unknownAmenities, parking: 'confirmed' },
    ...overrides,
  }
}

const sunny: WeatherSummary = { temperature: 22, weatherCode: 0, precipitationProbability: 10, label: '晴', fetchedAt: '' }

describe('recommendation reasons', () => {
  it('uses each place’s own data instead of one canned sentence', () => {
    const zoo = place('zoo', { highlights: ['動物萌友'] })
    const museum = place('museum', { setting: '室內', familyAmenities: { ...unknownAmenities, nursingRoom: 'confirmed' } })
    expect(reasonCandidates(zoo, sunny).some((reason) => reason.includes('動物萌友'))).toBe(true)
    expect(reasonCandidates(museum, sunny)).toContain('Q媽加分：有哺集乳室，餵奶換尿布比較從容。')
  })

  it('skips reasons already used so cards next to each other differ', () => {
    const places = ['a', 'b', 'c'].map((id) => place(id, { highlights: [`玩點${id}`] }))
    const used = new Set<string>()
    const reasons = places.map((item) => {
      const reason = reasonFor(item, sunny, used)
      used.add(reason)
      return reason
    })
    expect(new Set(reasons).size).toBe(reasons.length)
  })

  it('puts the rain backup reason first on rainy days for rainy-day places', () => {
    const rainy: WeatherSummary = { ...sunny, precipitationProbability: 80 }
    const indoor = place('indoor', { rainyDay: true, setting: '室內' })
    expect(reasonFor(indoor, rainy)).toContain('雨勢不穩')
    expect(reasonFor(indoor, sunny)).not.toContain('雨勢不穩')
  })

  it('ignores the 雨天備案 tag as a highlight', () => {
    const backup = place('backup', { highlights: ['雨天備案'] })
    expect(reasonCandidates(backup, sunny).some((reason) => reason.includes('「雨天備案」'))).toBe(false)
  })
})
