/**
 * 從舊的 GitHub Pages 網址搬資料過來。
 *
 * 瀏覽器依網址分開保存資料：使用者在 donald5043.github.io/HolidayGoWhere/
 * 存的收藏、行李清單、回報，Cloudflare 這邊讀不到。舊網址的轉址頁
 * （pages-redirect/index.html）會把那邊 localStorage 裡屬於這個站的 key 打包，
 * 放在網址 # 後面帶過來：
 *
 *   https://holidaygowhere.donald5043.workers.dev/#ghp-import=<payload>
 *
 * 放在 # 後面是因為這一段不會送到伺服器。這裡一讀到就馬上把它從網址列與
 * 瀏覽紀錄裡拿掉，換回原本的 #（多半是空的）。
 *
 * 合併原則：這邊已經有的資料優先，舊資料只補上這邊沒有的。收藏這類 id 清單取聯集。
 * 只搬一次，搬過之後再從舊網址過來也不會重複寫入，避免已刪掉的東西被舊資料救回來。
 */

export const IMPORT_HASH_PREFIX = '#ghp-import='
export const IMPORT_MARKER_KEY = 'holiday-go-where:imported-from-github-pages'

export type ImportPayload = {
  v: 1
  /** 原本網址 # 後面的部分（含 #），沒有就是空字串。 */
  route: string
  data: Record<string, string>
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
type LocationLike = Pick<Location, 'hash' | 'pathname' | 'search'>
type HistoryLike = Pick<History, 'replaceState' | 'state'>

function isOurKey(key: string): boolean {
  return key.startsWith('holiday-go-where:') || key === 'holiday-notification-seen'
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function base64UrlToBytes(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
  const stream = source.pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * 解開轉址頁送來的資料。第一個字元 `d` 表示 deflate-raw 壓縮，`j` 表示沒壓縮，
 * 後面接 base64url 的 JSON。解不開就回 undefined，不丟例外。
 */
export async function decodePayload(encoded: string): Promise<ImportPayload | undefined> {
  try {
    const kind = encoded.charAt(0)
    let bytes = base64UrlToBytes(decodeURIComponent(encoded.slice(1)))
    if (kind === 'd') bytes = await inflate(bytes)
    else if (kind !== 'j') return undefined
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!isPlainObject(parsed) || parsed.v !== 1 || !isPlainObject(parsed.data)) return undefined
    const data: Record<string, string> = {}
    for (const [key, value] of Object.entries(parsed.data)) {
      if (isOurKey(key) && typeof value === 'string') data[key] = value
    }
    const route = typeof parsed.route === 'string' && parsed.route.startsWith('#') ? parsed.route : ''
    return { v: 1, route, data }
  } catch {
    return undefined
  }
}

/**
 * 這邊已經有值時，怎麼把舊值併進來。回傳 undefined 表示維持這邊的值。
 * - 兩邊都是字串或數字的清單（收藏、喜歡／不喜歡、週末候選、行李清單）：取聯集，這邊的順序在前。
 * - 兩邊都是物件（回報）：逐項合併，這邊已有的優先。
 * - 其他（音效開關、裝置 id、對話紀錄等）：維持這邊的。
 */
export function mergeValue(current: string | null, incoming: string): string | undefined {
  if (current === null) return incoming
  let mine: unknown
  let theirs: unknown
  try {
    mine = JSON.parse(current)
    theirs = JSON.parse(incoming)
  } catch {
    return undefined
  }
  const isPrimitiveList = (value: unknown): value is Array<string | number> =>
    Array.isArray(value) && value.every((item) => typeof item === 'string' || typeof item === 'number')
  if (isPrimitiveList(mine) && isPrimitiveList(theirs)) {
    const merged = [...mine, ...theirs.filter((item) => !mine.includes(item))]
    return merged.length === mine.length ? undefined : JSON.stringify(merged)
  }
  if (isPlainObject(mine) && isPlainObject(theirs)) {
    const added = Object.keys(theirs).filter((key) => !(key in mine))
    return added.length === 0 ? undefined : JSON.stringify({ ...theirs, ...mine })
  }
  return undefined
}

/** 把舊資料寫進這邊。回傳實際寫入的 key。已經搬過就什麼都不做。 */
export function applyImport(payload: ImportPayload, storage: StorageLike): string[] {
  if (storage.getItem(IMPORT_MARKER_KEY)) return []
  const written: string[] = []
  for (const [key, incoming] of Object.entries(payload.data)) {
    if (!isOurKey(key) || key === IMPORT_MARKER_KEY) continue
    const next = mergeValue(storage.getItem(key), incoming)
    if (next === undefined) continue
    storage.setItem(key, next)
    written.push(key)
  }
  storage.setItem(IMPORT_MARKER_KEY, new Date().toISOString())
  return written
}

/**
 * 啟動前呼叫。網址帶著舊網址的資料時，先把它從網址拿掉、寫進這邊，
 * 再把網址換回原本的 #。任何一步失敗都照常開站，不擋使用者。
 */
export async function importFromGithubPages(
  location: LocationLike = window.location,
  history: HistoryLike = window.history,
  getStorage: () => StorageLike = () => window.localStorage,
): Promise<void> {
  const { hash, pathname, search } = location
  if (!hash.startsWith(IMPORT_HASH_PREFIX)) return

  // 先把資料從網址列與瀏覽紀錄拿掉，再慢慢解。
  history.replaceState(history.state, '', pathname + search)

  const payload = await decodePayload(hash.slice(IMPORT_HASH_PREFIX.length))
  if (payload?.route) history.replaceState(history.state, '', pathname + search + payload.route)
  if (!payload) return

  try {
    applyImport(payload, getStorage())
  } catch {
    // 寫不進去（例如隱私模式）：網站照常開，舊資料還留在舊網址。
  }
}
