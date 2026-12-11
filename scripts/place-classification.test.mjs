// Run with: node --test scripts/place-classification.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { categoryFor, durationFor, settingFor } from './place-classification.mjs'

test('forest recreation areas are outdoor nature outings, not rainy-day or animal spots', () => {
  const name = '知本國家森林遊樂區'
  const text = `${name} 園區有遊客中心與生態展示館，可參加夜間觀察，也能看到蝴蝶與昆蟲。`
  assert.equal(categoryFor(name, text), '自然放電')
  assert.equal(settingFor(name, text), '室外')
  assert.equal(durationFor(null, name, text), '一日')
})

test('a park keeps the playground tag but not animal tags from its description', () => {
  const name = '獅山多功能運動公園'
  assert.equal(categoryFor(name, `${name} 設有兒童遊戲場，周邊可觀察蝴蝶。`), '親子樂園')
  assert.equal(categoryFor(name, `${name} 周邊可觀察蝴蝶與昆蟲。`), '自然放電')
})

test('names and strong description words still decide indoor places and animal spots', () => {
  assert.equal(categoryFor('臺北市立動物園', '動物園'), '動物萌友')
  assert.equal(categoryFor('海景樂活館', '館內有大型水族館'), '動物萌友')
  assert.equal(settingFor('國立臺灣科學教育館', '戶外廣場'), '室內')
  assert.equal(settingFor('某景點', '室內展區與戶外步道'), '室內外')
  assert.equal(durationFor(null, '瑞芳夜市', '小吃'), '晚上')
  assert.equal(durationFor(360, '某景點', ''), '一日')
})
