/**
 * resilient-sync.mjs
 *
 * Shared helpers that keep the daily place sync alive when one government
 * open-data host is slow or briefly broken.
 *
 * - fetchWithRetry: retries network errors, timeouts, HTTP 5xx and 429 with
 *   a growing wait between tries.
 * - carryOverPlaces: when a source still fails, reuse that source's places from
 *   the last committed data (git HEAD), so one bad host no longer stops the
 *   whole sync or drops its places from the site.
 */

import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

export const REGION_FILES = [
  'places-north.json',
  'places-central.json',
  'places-south.json',
  'places-east.json',
  'places-islands.json',
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function isRetryableStatus(status) {
  return status === 429 || status >= 500
}

/**
 * fetch() with retries. Throws the last error when every try fails.
 * Non-retryable HTTP errors (e.g. 404) fail at once.
 */
export async function fetchWithRetry(url, init = {}, options = {}) {
  const {
    attempts = Number(process.env.SYNC_FETCH_ATTEMPTS) || 4,
    timeoutMs = 30000,
    delaysMs = [5000, 20000, 60000],
    label = String(url),
    fetchImpl = fetch,
    wait = sleep,
  } = options
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let response
    try {
      response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
    } catch (error) {
      lastError = error
    }
    if (response) {
      if (response.ok) return response
      lastError = new Error(`HTTP ${response.status}: ${label}`)
      if (!isRetryableStatus(response.status)) throw lastError
    }
    if (attempt < attempts) {
      const delay = delaysMs[Math.min(attempt - 1, delaysMs.length - 1)]
      console.warn(`${label} 第 ${attempt} 次失敗（${describeError(lastError)}），${Math.round(delay / 1000)} 秒後重試`)
      await wait(delay)
    }
  }
  throw lastError
}

/** Retry any async task (for downloads that do not use fetch). */
export async function retryAsync(task, { attempts = 3, delaysMs = [5000, 20000], label = 'task', wait = sleep } = {}) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task()
    } catch (error) {
      lastError = error
      if (attempt < attempts) {
        const delay = delaysMs[Math.min(attempt - 1, delaysMs.length - 1)]
        console.warn(`${label} 第 ${attempt} 次失敗（${describeError(error)}），${Math.round(delay / 1000)} 秒後重試`)
        await wait(delay)
      }
    }
  }
  throw lastError
}

export async function fetchJsonWithRetry(url, init = {}, options = {}) {
  const response = await fetchWithRetry(url, init, options)
  return response.json()
}

export function describeError(error) {
  const cause = error?.cause
  const causeText = cause?.code || cause?.message || (cause?.errors?.[0]?.code ?? '')
  return [error?.message, causeText].filter(Boolean).join(' / ')
}

/** Read the region files as they were last committed. Missing files give []. */
export function readCommittedPlaces({ root = ROOT, files = REGION_FILES } = {}) {
  const places = []
  for (const file of files) {
    try {
      const text = execFileSync('git', ['show', `HEAD:src/generated/${file}`], {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      places.push(...JSON.parse(text))
    } catch {
      // No git history or file not committed yet: nothing to carry over.
    }
  }
  return places
}

/** Places from one source in the last committed data, picked by id prefix. */
export function carryOverPlaces(idPrefix, { committedPlaces } = {}) {
  const places = committedPlaces ?? readCommittedPlaces()
  return places.filter((place) => String(place?.id || '').startsWith(idPrefix))
}

/**
 * Print a GitHub Actions warning (plain text locally) that a source failed and
 * its previous places were kept.
 */
export function warnSourceFallback(sourceLabel, error, keptCount) {
  const message = `${sourceLabel}抓取失敗（${describeError(error)}），沿用上次的 ${keptCount} 筆資料`
  if (process.env.GITHUB_ACTIONS) console.log(`::warning::${message}`)
  else console.warn(message)
}
