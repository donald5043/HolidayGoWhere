import { describe, expect, it } from 'vitest'
import {
  applyImport,
  decodePayload,
  importFromGithubPages,
  IMPORT_MARKER_KEY,
  mergeValue,
} from './githubPagesImport'

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value) },
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 跟 pages-redirect/index.html 同一種包法。 */
async function encode(payload: unknown, compress = true): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload))
  if (!compress) return 'j' + toBase64Url(json)
  const source = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(json); c.close() } })
  const deflated = await new Response(source.pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()
  return 'd' + toBase64Url(new Uint8Array(deflated))
}

function fakeLocation(href: string) {
  const state = { url: new URL(href) }
  return {
    get location() {
      return { hash: state.url.hash, pathname: state.url.pathname, search: state.url.search }
    },
    history: {
      state: null,
      replaceState: (_s: unknown, _t: string, next: string) => { state.url = new URL(next, state.url) },
    },
    get href() { return state.url.href },
  }
}

describe('舊 GitHub Pages 資料搬移：解碼', () => {
  it('解得開壓縮與未壓縮兩種格式，中文不會壞', async () => {
    const payload = { v: 1, route: '', data: { 'holiday-go-where:favorites': '["台北市立動物園"]' } }
    expect(await decodePayload(await encode(payload))).toEqual(payload)
    expect(await decodePayload(await encode(payload, false))).toEqual(payload)
  })

  it('只收這個站自己的 key，值必須是字串', async () => {
    const decoded = await decodePayload(await encode({
      v: 1,
      route: '',
      data: { 'holiday-go-where:sound': 'on', 'fateverse:x': 'no', 'holiday-go-where:bad': 1 },
    }))
    expect(decoded?.data).toEqual({ 'holiday-go-where:sound': 'on' })
  })

  it('格式不對就回 undefined', async () => {
    expect(await decodePayload('xabc')).toBeUndefined()
    expect(await decodePayload('d!!!')).toBeUndefined()
  })
})

describe('舊 GitHub Pages 資料搬移：合併', () => {
  it('這邊沒有就整筆補上', () => {
    expect(mergeValue(null, '["a"]')).toBe('["a"]')
  })

  it('收藏取聯集，這邊的順序在前', () => {
    expect(mergeValue('["b","a"]', '["a","c"]')).toBe('["b","a","c"]')
    expect(mergeValue('["a"]', '["a"]')).toBeUndefined()
  })

  it('回報逐項合併，這邊已有的優先', () => {
    const merged = JSON.parse(mergeValue('{"p1":{"v":"mine"}}', '{"p1":{"v":"old"},"p2":{"v":"old"}}')!)
    expect(merged).toEqual({ p1: { v: 'mine' }, p2: { v: 'old' } })
  })

  it('音效開關、裝置 id 這類單一值維持這邊的', () => {
    expect(mergeValue('off', 'on')).toBeUndefined()
    expect(mergeValue('"x"', '"y"')).toBeUndefined()
  })

  it('寫入後留下已搬過的記號，第二次不再寫入', () => {
    const storage = memoryStorage()
    const payload = { v: 1 as const, route: '', data: { 'holiday-go-where:favorites': '["a"]' } }
    expect(applyImport(payload, storage)).toEqual(['holiday-go-where:favorites'])
    expect(storage.getItem(IMPORT_MARKER_KEY)).toBeTruthy()

    storage.setItem('holiday-go-where:favorites', '[]')
    expect(applyImport(payload, storage)).toEqual([])
    expect(storage.getItem('holiday-go-where:favorites')).toBe('[]')
  })
})

describe('舊 GitHub Pages 資料搬移：網址', () => {
  it('讀完就把資料從網址拿掉，查詢字串留著', async () => {
    const encoded = await encode({ v: 1, route: '', data: { 'holiday-go-where:favorites': '["a"]' } })
    const page = fakeLocation(`https://holidaygowhere.donald5043.workers.dev/?classic=1#ghp-import=${encoded}`)
    const storage = memoryStorage()
    await importFromGithubPages(page.location, page.history, () => storage)
    expect(page.href).toBe('https://holidaygowhere.donald5043.workers.dev/?classic=1')
    expect(storage.getItem('holiday-go-where:favorites')).toBe('["a"]')
  })

  it('原本有 # 的話換回去', async () => {
    const encoded = await encode({ v: 1, route: '#map', data: {} })
    const page = fakeLocation(`https://holidaygowhere.donald5043.workers.dev/#ghp-import=${encoded}`)
    await importFromGithubPages(page.location, page.history, () => memoryStorage())
    expect(page.href).toBe('https://holidaygowhere.donald5043.workers.dev/#map')
  })

  it('資料壞掉也會把網址清乾淨', async () => {
    const page = fakeLocation('https://holidaygowhere.donald5043.workers.dev/#ghp-import=dbroken')
    await importFromGithubPages(page.location, page.history, () => memoryStorage())
    expect(page.href).toBe('https://holidaygowhere.donald5043.workers.dev/')
  })

  it('一般開站不做任何事', async () => {
    const page = fakeLocation('https://holidaygowhere.donald5043.workers.dev/#map')
    const storage = memoryStorage()
    await importFromGithubPages(page.location, page.history, () => storage)
    expect(page.href).toBe('https://holidaygowhere.donald5043.workers.dev/#map')
    expect(storage.map.size).toBe(0)
  })
})
