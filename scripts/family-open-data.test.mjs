// Run with: node --test scripts/family-open-data.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { matchFamilyOpenData, previousEvidenceBySource } from './family-open-data.mjs'

const toiletEvidence = { amenities: ['diaperTable'], source: '全國公廁建檔資料', label: 'A 公廁', url: 'u', note: '' }
const nursingEvidence = { amenities: ['nursingRoom'], source: '自願設置哺集乳室名單', label: 'B', url: 'u', note: '' }

test('keeps last sync toilet evidence for the same place when the toilet data is down', () => {
  const previous = [
    { name: '親子公園', city: '臺北市', familyAmenities: { evidence: [toiletEvidence, nursingEvidence] } },
    { name: '別的公園', city: '新北市', familyAmenities: { evidence: [nursingEvidence] } },
  ]
  const fallback = previousEvidenceBySource(previous, ['全國公廁建檔資料'])
  assert.equal(fallback.size, 1)
  const openData = { nursingByCity: new Map(), toiletsByCity: new Map(), previousEvidence: [fallback] }
  assert.deepEqual(matchFamilyOpenData({ name: '親子公園', city: '台北市' }, openData), [toiletEvidence])
  assert.deepEqual(matchFamilyOpenData({ name: '別的公園', city: '新北市' }, openData), [])
})
