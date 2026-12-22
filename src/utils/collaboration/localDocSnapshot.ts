import * as Y from 'yjs'

export const MAX_INITIAL_YJS_BYTES = 12 * 1024 * 1024

const DEFAULT_CLAIM_TITLE = '未命名新文档'
const MAX_CLAIM_TITLE_LENGTH = 200
const MAX_INITIAL_YJS_BASE64_LENGTH = Math.ceil((MAX_INITIAL_YJS_BYTES * 4) / 3) + 4
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/
const BTOA_CHUNK_SIZE = 0x8000

/**
 * 清洗认领文档标题：移除换行并折叠首尾空白，超 200 字符截断，空值回退为默认标题。
 */
export function sanitizeClaimTitle(rawTitle: unknown): string {
  if (typeof rawTitle !== 'string') {
    return DEFAULT_CLAIM_TITLE
  }
  const normalized = rawTitle
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, MAX_CLAIM_TITLE_LENGTH)
  return normalized.length > 0 ? normalized : DEFAULT_CLAIM_TITLE
}

/**
 * 将本地富文本与白板 Yjs 更新合并到同一份创世快照中，并返回两者存在状态。
 */
export function mergeLocalYjsUpdates(
  proseUpdate: Uint8Array | null | undefined,
  boardUpdate: Uint8Array | null | undefined,
): { mergedUpdate: Uint8Array; hasProse: boolean; hasBoard: boolean } {
  const mergedDoc = new Y.Doc()
  try {
    if (proseUpdate && proseUpdate.byteLength > 0) {
      Y.applyUpdate(mergedDoc, proseUpdate)
    }
    if (boardUpdate && boardUpdate.byteLength > 0) {
      Y.applyUpdate(mergedDoc, boardUpdate)
    }

    const mergedUpdate = Y.encodeStateAsUpdate(mergedDoc)
    const hasProse =
      mergedDoc.share.has('default') &&
      mergedDoc.getXmlFragment('default').length > 0
    const hasBoard =
      mergedDoc.getMap('tl_records_meta').size > 0 ||
      mergedDoc.getMap('tl_records_v3').size > 0 ||
      mergedDoc.getMap('tl_records_v2').size > 0 ||
      mergedDoc.getArray('tl_records').length > 0

    return { mergedUpdate, hasProse, hasBoard }
  } finally {
    mergedDoc.destroy()
  }
}

/**
 * 将 Yjs 二进制更新编码为 Base64 字符串，并强制校验字节上限。
 */
export function encodeYjsBase64(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array)) {
    throw new Error('Yjs 快照必须是 Uint8Array')
  }
  if (bytes.byteLength > MAX_INITIAL_YJS_BYTES) {
    throw new Error('Yjs 快照体积超出 12 MiB 上限')
  }

  if (typeof Buffer !== 'undefined') {
    return Buffer.from(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    ).toString('base64')
  }

  const chunks: string[] = []
  for (let offset = 0; offset < bytes.length; offset += BTOA_CHUNK_SIZE) {
    const slice = bytes.subarray(offset, offset + BTOA_CHUNK_SIZE)
    chunks.push(String.fromCharCode(...slice))
  }
  return btoa(chunks.join(''))
}

/**
 * 校验并解码 Base64 格式的 Yjs 快照，同时使用临时 Y.Doc 探测二进制更新合法性。
 */
export function decodeYjsBase64(encoded: unknown): Uint8Array {
  if (typeof encoded !== 'string') {
    throw new Error('Yjs 快照必须是 Base64 字符串')
  }
  const trimmed = encoded.trim()
  if (!trimmed) {
    throw new Error('Yjs 快照不能为空')
  }
  if (trimmed.length > MAX_INITIAL_YJS_BASE64_LENGTH) {
    throw new Error('Yjs Base64 快照长度超出上限')
  }
  if (trimmed.length % 4 !== 0 || !BASE64_PATTERN.test(trimmed)) {
    throw new Error('Yjs Base64 快照格式无效')
  }

  let bytes: Uint8Array
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(trimmed, 'base64'))
  } else {
    const binary = atob(trimmed)
    bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
  }

  if (bytes.byteLength === 0 || bytes.byteLength > MAX_INITIAL_YJS_BYTES) {
    throw new Error('Yjs 快照字节长度非法')
  }

  const probe = new Y.Doc()
  try {
    Y.applyUpdate(probe, bytes)
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Yjs 快照二进制已损坏: ${error.message}`
        : 'Yjs 快照二进制已损坏',
    )
  } finally {
    probe.destroy()
  }

  return bytes
}
