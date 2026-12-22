import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import * as Y from 'yjs'
import { createShapeId, createTLSchema } from '@tldraw/tlschema'
import {
  MAX_INITIAL_YJS_BYTES,
  decodeYjsBase64,
  encodeYjsBase64,
  mergeLocalYjsUpdates,
  sanitizeClaimTitle,
} from '../../src/utils/collaboration/localDocSnapshot.ts'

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

const { BOARD_RECORDS, assertBoard, initializeBoard } = await import(
  '../../src/utils/collaboration/tldrawYjsMigration.ts'
)
const { createYRecord } = await import(
  '../../src/utils/collaboration/tldrawYjsRecords.ts'
)
const { hasIndexedDb } = await import(
  '../../src/utils/collaboration/localDocClaimClient.ts'
)

test('sanitizeClaimTitle trims whitespace, collapses newlines, truncates >200 chars, and falls back to default', () => {
  assert.equal(sanitizeClaimTitle(null), '未命名新文档')
  assert.equal(sanitizeClaimTitle(undefined), '未命名新文档')
  assert.equal(sanitizeClaimTitle(123), '未命名新文档')
  assert.equal(sanitizeClaimTitle('   \r\n  \t  '), '未命名新文档')
  assert.equal(sanitizeClaimTitle('  第一行\r\n第二行\n第三行  '), '第一行 第二行 第三行')

  const longTitle = 'A'.repeat(230)
  const sanitizedLong = sanitizeClaimTitle(`  ${longTitle}  `)
  assert.equal(sanitizedLong.length, 200)
  assert.equal(sanitizedLong, 'A'.repeat(200))
})

test('mergeLocalYjsUpdates preserves prose-only Y.XmlFragment("default") with hasProse=true and hasBoard=false', () => {
  const proseDoc = new Y.Doc()
  try {
    const fragment = proseDoc.getXmlFragment('default')
    const paragraph = new Y.XmlElement('paragraph')
    paragraph.insert(0, [new Y.XmlText('离线创作富文本内容')])
    fragment.insert(0, [paragraph])

    const proseUpdate = Y.encodeStateAsUpdate(proseDoc)
    const { mergedUpdate, hasProse, hasBoard } = mergeLocalYjsUpdates(
      proseUpdate,
      null,
    )

    assert.equal(hasProse, true)
    assert.equal(hasBoard, false)

    const restored = new Y.Doc()
    try {
      Y.applyUpdate(restored, mergedUpdate)
      const restoredFragment = restored.getXmlFragment('default')
      assert.equal(restoredFragment.length, 1)
      assert.equal(
        restoredFragment.toJSON(),
        '<paragraph>离线创作富文本内容</paragraph>',
      )
    } finally {
      restored.destroy()
    }
  } finally {
    proseDoc.destroy()
  }
})

test('mergeLocalYjsUpdates orthogonally merges prose and v3 board records and passes assertBoard', () => {
  const schema = createTLSchema()
  const proseDoc = new Y.Doc()
  const boardDoc = new Y.Doc()

  try {
    const fragment = proseDoc.getXmlFragment('default')
    const paragraph = new Y.XmlElement('paragraph')
    paragraph.insert(0, [new Y.XmlText('同步上云正文')])
    fragment.insert(0, [paragraph])

    initializeBoard(boardDoc, schema, { allowLegacy: false })
    const root = boardDoc.getMap(BOARD_RECORDS)
    const pageId = [...root.keys()].find((key) => key.startsWith('page:'))
    assert.ok(pageId)

    const shapeId = createShapeId('local-geo-1')
    const shapeRecord = schema.types.shape.create({
      id: shapeId,
      typeName: 'shape',
      type: 'geo',
      x: 120,
      y: 80,
      rotation: 0,
      index: 'a1',
      parentId: pageId,
      isLocked: false,
      opacity: 1,
      meta: {},
      props: {
        geo: 'rectangle',
        w: 160,
        h: 90,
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
    root.set(shapeId, createYRecord(shapeRecord, true))

    const { mergedUpdate, hasProse, hasBoard } = mergeLocalYjsUpdates(
      Y.encodeStateAsUpdate(proseDoc),
      Y.encodeStateAsUpdate(boardDoc),
    )

    assert.equal(hasProse, true)
    assert.equal(hasBoard, true)

    const restored = new Y.Doc()
    try {
      Y.applyUpdate(restored, mergedUpdate)
      assertBoard(restored, schema)
      assert.equal(
        initializeBoard(restored, schema, { allowLegacy: false }),
        0,
      )

      const restoredRoot = restored.getMap(BOARD_RECORDS)
      assert.equal(
        [...restoredRoot.keys()].filter((key) => key.startsWith('page:'))
          .length,
        1,
      )
      assert.ok(restoredRoot.has(shapeId))
      assert.equal(
        restored.getXmlFragment('default').toJSON(),
        '<paragraph>同步上云正文</paragraph>',
      )
    } finally {
      restored.destroy()
    }
  } finally {
    proseDoc.destroy()
    boardDoc.destroy()
  }
})

test('encodeYjsBase64 and decodeYjsBase64 roundtrip valid updates and reject malformed or oversized payloads', () => {
  const doc = new Y.Doc()
  try {
    doc.getMap('meta').set('ok', true)
    const update = Y.encodeStateAsUpdate(doc)
    const encoded = encodeYjsBase64(update)
    const decoded = decodeYjsBase64(`  ${encoded}  `)
    assert.deepEqual(decoded, update)
  } finally {
    doc.destroy()
  }

  assert.throws(() => decodeYjsBase64(''), /不能为空/)
  assert.throws(() => decodeYjsBase64('   '), /不能为空/)
  assert.throws(() => decodeYjsBase64(null), /Base64 字符串/)
  assert.throws(() => decodeYjsBase64('not-valid-base64!!!'), /格式无效/)

  const corruptBase64 = Buffer.from([255, 255, 255, 255]).toString('base64')
  assert.throws(() => decodeYjsBase64(corruptBase64), /损坏/)

  const oversized = new Uint8Array(MAX_INITIAL_YJS_BYTES + 1)
  assert.throws(() => encodeYjsBase64(oversized), /12 MiB/)
})

test('mergeLocalYjsUpdates(null, null) roundtrips cleanly through encodeYjsBase64 and decodeYjsBase64', () => {
  const { mergedUpdate, hasProse, hasBoard } = mergeLocalYjsUpdates(null, null)
  assert.equal(hasProse, false)
  assert.equal(hasBoard, false)

  const encoded = encodeYjsBase64(mergedUpdate)
  const decoded = decodeYjsBase64(encoded)
  assert.deepEqual(decoded, mergedUpdate)

  const probe = new Y.Doc()
  try {
    Y.applyUpdate(probe, decoded)
    assert.equal(probe.share.size, 0)
  } finally {
    probe.destroy()
  }
})

test('hasIndexedDb probes database existence without creating empty ghost databases', async () => {
  assert.equal(await hasIndexedDb('room-1', undefined), false)
  assert.equal(
    await hasIndexedDb('   ', {
      databases: async () => [{ name: '   ' }],
    }),
    false,
  )

  const modernFactory = {
    databases: async () => [{ name: 'room-exists' }, { name: 'room-other' }],
  }
  assert.equal(await hasIndexedDb('room-exists', modernFactory), true)
  assert.equal(await hasIndexedDb('room-missing', modernFactory), false)

  // 降级路径（无 databases()）：新库触发 oldVersion=0，必须中止事务并清理，不留下空库
  let aborted = false
  const deletedNames = []
  const missingFallbackFactory = {
    open(name) {
      const req = {
        transaction: {
          abort() {
            aborted = true
          },
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      }
      queueMicrotask(() => {
        req.onupgradeneeded?.({ oldVersion: 0 })
        req.onerror?.()
      })
      assert.equal(name, 'room-ghost')
      return req
    },
    deleteDatabase(name) {
      deletedNames.push(name)
      return {}
    },
  }
  assert.equal(await hasIndexedDb('room-ghost', missingFallbackFactory), false)
  assert.equal(aborted, true)
  assert.deepEqual(deletedNames, ['room-ghost'])

  // 降级路径：已存在库不触发 onupgradeneeded，成功后必须 close() 并返回 true
  let closed = false
  const existingFallbackFactory = {
    open() {
      const req = {
        result: {
          close() {
            closed = true
          },
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      }
      queueMicrotask(() => {
        req.onsuccess?.()
      })
      return req
    },
  }
  assert.equal(
    await hasIndexedDb('room-existing', existingFallbackFactory),
    true,
  )
  assert.equal(closed, true)
})
