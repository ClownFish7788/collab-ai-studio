import { IndexeddbPersistence, fetchUpdates } from 'y-indexeddb'
import * as Y from 'yjs'
import {
  encodeYjsBase64,
  mergeLocalYjsUpdates,
  sanitizeClaimTitle,
} from './localDocSnapshot'

export interface LocalDocumentClaimPayload {
  roomId: string
  title: string
  initialYjsUpdateBase64: string
  hasProse: boolean
  hasBoard: boolean
}

function cleanupEmptyIndexedDb(idbFactory: IDBFactory, dbName: string): void {
  try {
    if (typeof idbFactory.deleteDatabase === 'function') {
      idbFactory.deleteDatabase(dbName)
    }
  } catch {
    // 忽略降级探测时的清理异常
  }
}

/**
 * 零副作用探测指定名称的浏览器 IndexedDB 是否已存在，不会遗留新的空数据库。
 */
export async function hasIndexedDb(
  dbName: string,
  idbFactory: IDBFactory | undefined = typeof indexedDB !== 'undefined'
    ? indexedDB
    : undefined,
): Promise<boolean> {
  if (!idbFactory || !dbName.trim()) {
    return false
  }

  if (typeof idbFactory.databases === 'function') {
    const databases = await idbFactory.databases()
    return databases.some((entry) => entry?.name === dbName)
  }

  return new Promise<boolean>((resolve) => {
    let settled = false
    let missing = false
    const finish = (exists: boolean) => {
      if (settled) return
      settled = true
      resolve(exists)
    }

    const request = idbFactory.open(dbName)
    request.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        missing = true
        try {
          request.transaction?.abort()
        } catch {
          // 事务中止后会触发 onerror，并在该回调中收尾返回 false
        }
      }
    }
    request.onsuccess = () => {
      try {
        request.result?.close?.()
      } catch {
        // 忽略关闭句柄异常
      }
      if (missing) {
        cleanupEmptyIndexedDb(idbFactory, dbName)
        finish(false)
        return
      }
      finish(true)
    }
    request.onerror = () => {
      if (missing) {
        cleanupEmptyIndexedDb(idbFactory, dbName)
      }
      finish(false)
    }
    request.onblocked = () => {
      if (missing) {
        finish(false)
      }
    }
  })
}

/**
 * 若对应名称的本地 IndexedDB 已存在，则读取完整 Yjs 状态快照并立即释放连接；否则返回 null。
 */
export async function readLocalYjsUpdate(
  dbName: string,
): Promise<Uint8Array | null> {
  if (!(await hasIndexedDb(dbName))) {
    return null
  }

  const doc = new Y.Doc()
  const persistence = new IndexeddbPersistence(dbName, doc)
  try {
    await persistence.whenSynced
    await fetchUpdates(persistence)
    return Y.encodeStateAsUpdate(doc)
  } finally {
    await persistence.destroy()
    doc.destroy()
  }
}

/**
 * 收集本地离线文档的标题、富文本与白板 CRDT 状态，并合并编码为单次上云认领载荷。
 */
export async function collectLocalDocumentClaimPayload(
  roomId: string,
): Promise<LocalDocumentClaimPayload> {
  const { getTitle } = await import('@/utils/storage/db')
  const [rawTitle, proseUpdate, boardUpdate] = await Promise.all([
    getTitle(roomId),
    readLocalYjsUpdate(roomId),
    readLocalYjsUpdate('room-' + roomId),
  ])

  const { mergedUpdate, hasProse, hasBoard } = mergeLocalYjsUpdates(
    proseUpdate,
    boardUpdate,
  )

  return {
    roomId,
    title: sanitizeClaimTitle(rawTitle),
    initialYjsUpdateBase64: encodeYjsBase64(mergedUpdate),
    hasProse,
    hasBoard,
  }
}
