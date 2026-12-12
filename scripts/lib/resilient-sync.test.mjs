// Run with: node --test scripts/lib/resilient-sync.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { carryOverPlaces, fetchWithRetry, retryAsync } from './resilient-sync.mjs'

const noWait = async () => {}
const quiet = () => {}

function fakeFetch(results) {
  let calls = 0
  const impl = async () => {
    const next = results[Math.min(calls, results.length - 1)]
    calls += 1
    if (next instanceof Error) throw next
    return { ok: next >= 200 && next < 300, status: next, json: async () => ({ status: next }) }
  }
  return { impl, calls: () => calls }
}

test('retries HTTP 500 and network errors, then returns the good response', async (t) => {
  t.mock.method(console, 'warn', quiet)
  const fake = fakeFetch([500, new TypeError('fetch failed'), 200])
  const response = await fetchWithRetry('https://example.test/a', {}, { fetchImpl: fake.impl, wait: noWait })
  assert.equal(response.status, 200)
  assert.equal(fake.calls(), 3)
})

test('gives up after the last attempt with the last error', async (t) => {
  t.mock.method(console, 'warn', quiet)
  const fake = fakeFetch([503])
  await assert.rejects(
    fetchWithRetry('https://example.test/b', {}, { fetchImpl: fake.impl, wait: noWait, attempts: 3, label: 'B' }),
    /HTTP 503: B/,
  )
  assert.equal(fake.calls(), 3)
})

test('does not retry a 404', async () => {
  const fake = fakeFetch([404, 200])
  await assert.rejects(fetchWithRetry('https://example.test/c', {}, { fetchImpl: fake.impl, wait: noWait }), /HTTP 404/)
  assert.equal(fake.calls(), 1)
})

test('retryAsync retries a failing task', async (t) => {
  t.mock.method(console, 'warn', quiet)
  let calls = 0
  const value = await retryAsync(async () => {
    calls += 1
    if (calls < 2) throw new Error('flaky')
    return 'ok'
  }, { wait: noWait })
  assert.equal(value, 'ok')
  assert.equal(calls, 2)
})

test('carryOverPlaces keeps only the source prefix', () => {
  const committedPlaces = [
    { id: 'forest-ra-1', name: 'A' },
    { id: 'farm-9', name: 'B' },
    { id: 'Attraction_1', name: 'C' },
    { id: 'forest-fp-2', name: 'D' },
  ]
  assert.deepEqual(carryOverPlaces('forest-', { committedPlaces }).map((p) => p.name), ['A', 'D'])
})

test('readCommittedPlaces finds committed region data in this repo', async () => {
  const { readCommittedPlaces } = await import('./resilient-sync.mjs')
  const places = readCommittedPlaces({ files: ['places-east.json'] })
  assert.ok(places.length > 0)
})
