import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import * as Y from 'yjs'
import {
  DocumentRecordType,
  PageRecordType,
  createShapeId,
  createTLSchema,
} from '@tldraw/tlschema'
import { getIndexAbove } from '@tldraw/utils'

const srcRootUrl = new URL('../../src/', import.meta.url)

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const mapped = new URL(specifier.slice(2), srcRootUrl)
      if (existsSync(fileURLToPath(mapped))) {
        return nextResolve(mapped.href, context)
      }
      const withTs = new URL(`${specifier.slice(2)}.ts`, srcRootUrl)
      if (existsSync(fileURLToPath(withTs))) {
        return nextResolve(withTs.href, context)
      }
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.includes('/src/')
    ) {
      const withTs = new URL(`${specifier}.ts`, context.parentURL)
      if (existsSync(fileURLToPath(withTs))) {
        return nextResolve(withTs.href, context)
      }
    }

    return nextResolve(specifier, context)
  },
})

const { createBoardRoom } = await import('../../src/lib/boardRoomProtocol.ts')
const { mergeLocalYjsUpdates } = await import(
  '../../src/utils/collaboration/localDocSnapshot.ts'
)
const { BOARD_META, BOARD_RECORDS, assertBoard, initializeBoard } =
  await import('../../src/utils/collaboration/tldrawYjsMigration.ts')
const { createYRecord } = await import(
  '../../src/utils/collaboration/tldrawYjsRecords.ts'
)

function createFakeRoomClient() {
  const rooms = new Map()
  const deletedRoomIds = []

  return {
    rooms,
    deletedRoomIds,
    async createRoom(roomId, options) {
      if (rooms.has(roomId)) {
        throw { status: 409 }
      }
      rooms.set(roomId, {
        metadata: { ...(options?.metadata ?? {}) },
        yDoc: new Y.Doc(),
      })
    },
    async getRoom(roomId) {
      const room = rooms.get(roomId)
      if (!room) {
        throw { status: 404 }
      }
      return {
        id: roomId,
        metadata: { ...room.metadata },
      }
    },
    async sendYjsBinaryUpdate(roomId, update) {
      const room = rooms.get(roomId)
      if (!room) {
        throw { status: 404 }
      }
      Y.applyUpdate(room.yDoc, new Uint8Array(update))
    },
    async getYjsDocumentAsBinaryUpdate(roomId) {
      const room = rooms.get(roomId)
      if (!room) {
        throw { status: 404 }
      }
      const bytes = Y.encodeStateAsUpdate(room.yDoc)
      return bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      )
    },
    async updateRoom(roomId, options) {
      const room = rooms.get(roomId)
      if (!room) {
        throw { status: 404 }
      }
      room.metadata = {
        ...room.metadata,
        ...(options?.metadata ?? {}),
      }
    },
    async deleteRoom(roomId) {
      deletedRoomIds.push(roomId)
      const room = rooms.get(roomId)
      room?.yDoc.destroy()
      rooms.delete(roomId)
    },
    destroyAll() {
      for (const room of rooms.values()) {
        room.yDoc.destroy()
      }
      rooms.clear()
    },
  }
}

test('createBoardRoom claims offline v3 board + prose with zero CRDT conflict or duplicate pages', async () => {
  const schema = createTLSchema()
  const fakeClient = createFakeRoomClient()
  const boardDoc = new Y.Doc()
  const proseDoc = new Y.Doc()

  try {
    initializeBoard(boardDoc, schema, { allowLegacy: false })
    const root = boardDoc.getMap(BOARD_RECORDS)
    const originalPageIds = [...root.keys()].filter((key) =>
      key.startsWith('page:'),
    )
    assert.equal(originalPageIds.length, 1)
    const firstPageRecord = root.get(originalPageIds[0])
    const firstPageIndex = String(firstPageRecord.get('index'))

    // 修改 document:document 的 gridSize，验证不会被服务端默认值覆盖
    const docRecord = root.get('document:document')
    assert.ok(docRecord)
    docRecord.set('gridSize', 20)

    // 添加第二个页面和一个图形，验证本地自定义结构完整保留
    const secondPage = PageRecordType.create({
      id: PageRecordType.createId('offline-page-2'),
      name: 'Page 2',
      index: getIndexAbove(firstPageIndex),
    })
    root.set(secondPage.id, createYRecord(secondPage, true))

    const shapeId = createShapeId('offline-shape-1')
    const shape = schema.types.shape.create({
      id: shapeId,
      typeName: 'shape',
      type: 'geo',
      x: 40,
      y: 60,
      rotation: 0,
      index: 'a1',
      parentId: originalPageIds[0],
      isLocked: false,
      opacity: 1,
      meta: {},
      props: {
        geo: 'rectangle',
        w: 120,
        h: 80,
        dash: 'draw',
        growY: 0,
        url: '',
        scale: 1,
        color: 'black',
        labelColor: 'black',
        fill: 'none',
        size: 'm',
        font: 'draw',
        align: 'middle',
        verticalAlign: 'middle',
        richText: { type: 'doc', content: [{ type: 'paragraph' }] },
      },
    })
    root.set(shapeId, createYRecord(shape, true))

    const expectedPageIds = [...root.keys()]
      .filter((key) => key.startsWith('page:'))
      .sort()

    const paragraph = new Y.XmlElement('paragraph')
    paragraph.insert(0, [new Y.XmlText('离线创作富文本')])
    proseDoc.getXmlFragment('default').insert(0, [paragraph])

    const { mergedUpdate } = mergeLocalYjsUpdates(
      Y.encodeStateAsUpdate(proseDoc),
      Y.encodeStateAsUpdate(boardDoc),
    )

    let publishCount = 0
    const result = await createBoardRoom(
      fakeClient,
      'room_1',
      'user_1',
      async () => {
        publishCount += 1
        return { roomId: 'room_1', title: '我的离线白板' }
      },
      { initialYjsUpdate: mergedUpdate },
    )

    assert.equal(publishCount, 1)
    assert.deepEqual(result, { roomId: 'room_1', title: '我的离线白板' })

    const cloudRoom = fakeClient.rooms.get('room_1')
    assert.ok(cloudRoom)
    assert.equal(cloudRoom.metadata.boardProtocol, '3')
    assert.equal(cloudRoom.metadata.boardBootstrapOwner, 'user_1')

    assertBoard(cloudRoom.yDoc, schema)
    const cloudRoot = cloudRoom.yDoc.getMap(BOARD_RECORDS)
    const cloudPageIds = [...cloudRoot.keys()]
      .filter((key) => key.startsWith('page:'))
      .sort()
    assert.deepEqual(cloudPageIds, expectedPageIds)
    assert.equal(cloudRoot.get('document:document')?.get('gridSize'), 20)
    assert.ok(cloudRoot.has(shapeId))
    assert.equal(
      cloudRoom.yDoc.getXmlFragment('default').toJSON(),
      '<paragraph>离线创作富文本</paragraph>',
    )

    // 将云端快照回灌本地 boardDoc，确认不会产生额外幽灵页面
    const cloudBinary = new Uint8Array(
      await fakeClient.getYjsDocumentAsBinaryUpdate('room_1'),
    )
    Y.applyUpdate(boardDoc, cloudBinary)
    const syncedLocalPageIds = [...boardDoc.getMap(BOARD_RECORDS).keys()]
      .filter((key) => key.startsWith('page:'))
      .sort()
    assert.deepEqual(syncedLocalPageIds, expectedPageIds)
  } finally {
    boardDoc.destroy()
    proseDoc.destroy()
    fakeClient.destroyAll()
  }
})

test('createBoardRoom auto-initializes v3 board while preserving prose-only offline snapshot', async () => {
  const schema = createTLSchema()
  const fakeClient = createFakeRoomClient()
  const proseDoc = new Y.Doc()

  try {
    const paragraph = new Y.XmlElement('paragraph')
    paragraph.insert(0, [new Y.XmlText('仅含富文本的离线文档')])
    proseDoc.getXmlFragment('default').insert(0, [paragraph])

    const { mergedUpdate } = mergeLocalYjsUpdates(
      Y.encodeStateAsUpdate(proseDoc),
      null,
    )

    let publishCount = 0
    await createBoardRoom(
      fakeClient,
      'room_prose_only',
      'user_1',
      async () => {
        publishCount += 1
        return { ok: true }
      },
      { initialYjsUpdate: mergedUpdate },
    )

    assert.equal(publishCount, 1)
    const cloudRoom = fakeClient.rooms.get('room_prose_only')
    assert.ok(cloudRoom)

    assertBoard(cloudRoom.yDoc, schema)
    assert.equal(cloudRoom.yDoc.getMap(BOARD_META).get('format'), 3)

    const cloudRoot = cloudRoom.yDoc.getMap(BOARD_RECORDS)
    const pageKeys = [...cloudRoot.keys()].filter((key) =>
      key.startsWith('page:'),
    )
    assert.equal(pageKeys.length, 1)
    assert.equal(cloudRoot.get(pageKeys[0])?.get('name'), 'Page 1')
    assert.equal(
      cloudRoom.yDoc.getXmlFragment('default').toJSON(),
      '<paragraph>仅含富文本的离线文档</paragraph>',
    )
  } finally {
    proseDoc.destroy()
    fakeClient.destroyAll()
  }
})

test('createBoardRoom rejects legacy v1 board snapshot without silent upgrade and rolls back room', async () => {
  const fakeClient = createFakeRoomClient()
  const legacyDoc = new Y.Doc()

  try {
    const legacyDocument = DocumentRecordType.create({
      id: DocumentRecordType.createId('document'),
    })
    const legacyPage = PageRecordType.create({
      id: PageRecordType.createId('page'),
      name: 'Page 1',
      index: getIndexAbove(null),
    })
    legacyDoc.getArray('tl_records').push([
      { key: legacyDocument.id, val: legacyDocument },
      { key: legacyPage.id, val: legacyPage },
    ])

    let publishCalled = false
    await assert.rejects(
      () =>
        createBoardRoom(
          fakeClient,
          'room_legacy',
          'user_1',
          async () => {
            publishCalled = true
            return { ok: true }
          },
          { initialYjsUpdate: Y.encodeStateAsUpdate(legacyDoc) },
        ),
      /旧白板/,
    )

    assert.equal(publishCalled, false)
    assert.deepEqual(fakeClient.deletedRoomIds, ['room_legacy'])
    assert.equal(fakeClient.rooms.has('room_legacy'), false)
  } finally {
    legacyDoc.destroy()
    fakeClient.destroyAll()
  }
})

test('createBoardRoom initializes a clean v3 board when initialYjsUpdate is omitted', async () => {
  const schema = createTLSchema()
  const fakeClient = createFakeRoomClient()

  try {
    let publishCount = 0
    const created = await createBoardRoom(
      fakeClient,
      'room_blank',
      'user_1',
      async () => {
        publishCount += 1
        return { roomId: 'room_blank' }
      },
    )

    assert.equal(publishCount, 1)
    assert.deepEqual(created, { roomId: 'room_blank' })

    const cloudRoom = fakeClient.rooms.get('room_blank')
    assert.ok(cloudRoom)
    assert.equal(cloudRoom.metadata.boardProtocol, '3')
    assert.equal(cloudRoom.metadata.boardBootstrapOwner, 'user_1')
    assertBoard(cloudRoom.yDoc, schema)
    const pageKeys = [...cloudRoom.yDoc.getMap(BOARD_RECORDS).keys()].filter(
      (key) => key.startsWith('page:'),
    )
    assert.equal(pageKeys.length, 1)
  } finally {
    fakeClient.destroyAll()
  }
})

test('createBoardRoom allows 409 idempotent retry for same ownerId and rejects different ownerId', async () => {
  const schema = createTLSchema()
  const fakeClient = createFakeRoomClient()

  try {
    // 场景 A：已处于协议 3 的房间，同一 ownerId 重试幂等通过
    await createBoardRoom(fakeClient, 'room_retry_v3', 'user_1', async () => ({
      step: 1,
    }))
    let retryPublishCount = 0
    const retried = await createBoardRoom(
      fakeClient,
      'room_retry_v3',
      'user_1',
      async () => {
        retryPublishCount += 1
        return { step: 2 }
      },
    )
    assert.equal(retryPublishCount, 1)
    assert.deepEqual(retried, { step: 2 })

    // 场景 B：处于 initializing 且已写入有效快照的房间，同一 ownerId 重试完成并升级元数据到 3
    await fakeClient.createRoom('room_retry_init', {
      defaultAccesses: [],
      metadata: {
        boardProtocol: 'initializing',
        boardBootstrapOwner: 'user_1',
      },
    })
    const initDoc = new Y.Doc()
    try {
      initializeBoard(initDoc, schema, { allowLegacy: false })
      await fakeClient.sendYjsBinaryUpdate(
        'room_retry_init',
        Y.encodeStateAsUpdate(initDoc),
      )
    } finally {
      initDoc.destroy()
    }

    let initRetryPublish = 0
    await createBoardRoom(
      fakeClient,
      'room_retry_init',
      'user_1',
      async () => {
        initRetryPublish += 1
        return { ok: true }
      },
    )
    assert.equal(initRetryPublish, 1)
    assert.equal(
      fakeClient.rooms.get('room_retry_init')?.metadata.boardProtocol,
      '3',
    )

    // 场景 C：不同 ownerId 遇到 409 时必须严格拒绝且不调用 publish
    let foreignPublishCalled = false
    await assert.rejects(
      () =>
        createBoardRoom(
          fakeClient,
          'room_retry_v3',
          'user_2',
          async () => {
            foreignPublishCalled = true
            return { ok: true }
          },
        ),
      (err) =>
        Boolean(err && typeof err === 'object' && err.status === 409),
    )
    assert.equal(foreignPublishCalled, false)
  } finally {
    fakeClient.destroyAll()
  }
})
