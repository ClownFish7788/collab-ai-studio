import test from 'node:test'
import assert from 'node:assert/strict'
import { BLOCK_CATALOG, filterBlocks } from '../../src/components/Editor/blocks/blockCatalog.ts'

test('BLOCK_CATALOG has 10 unique block ids', () => {
  assert.equal(BLOCK_CATALOG.length, 10)
  const ids = new Set(BLOCK_CATALOG.map((item) => item.id))
  assert.equal(ids.size, BLOCK_CATALOG.length)
})

test('every catalog entry has non-empty required fields (except paragraph markdownHint)', () => {
  for (const item of BLOCK_CATALOG) {
    assert.ok(item.id.length > 0)
    assert.ok(item.label.length > 0)
    assert.ok(item.icon.length > 0)
    assert.ok(Array.isArray(item.keywords) && item.keywords.length > 0)
    if (item.id === 'paragraph') {
      assert.equal(item.markdownHint, '')
    } else {
      assert.ok(item.markdownHint.length > 0)
    }
  }
})

test('empty or whitespace query returns all items in original order as a new array', () => {
  const result = filterBlocks(BLOCK_CATALOG, '   ')
  assert.deepEqual(
    result.map((i) => i.id),
    BLOCK_CATALOG.map((i) => i.id),
  )
  assert.notEqual(result, BLOCK_CATALOG)
})

test('pinyin abbreviation "bt" matches all 3 heading blocks', () => {
  const result = filterBlocks(BLOCK_CATALOG, 'bt')
  assert.deepEqual(
    result.map((i) => i.id),
    ['heading1', 'heading2', 'heading3'],
  )
})

test('query "h2" ranks heading2 first', () => {
  const result = filterBlocks(BLOCK_CATALOG, 'h2')
  assert.ok(result.length >= 1)
  assert.equal(result[0].id, 'heading2')
})

test('Chinese label query "标题" matches all 3 heading blocks in order', () => {
  const result = filterBlocks(BLOCK_CATALOG, '标题')
  assert.deepEqual(
    result.map((i) => i.id),
    ['heading1', 'heading2', 'heading3'],
  )
})

test('query "  H1 " trims whitespace and ignores case', () => {
  const result = filterBlocks(BLOCK_CATALOG, '  H1 ')
  assert.deepEqual(
    result.map((i) => i.id),
    ['heading1'],
  )
})

test('unmatched query returns empty array', () => {
  const result = filterBlocks(BLOCK_CATALOG, 'zzz-not-exist')
  assert.deepEqual(result, [])
})

test('ranking prioritizes label startsWith over keyword startsWith over label includes', () => {
  const sample = [
    {
      id: 'bulletList',
      label: '无序列表',
      keywords: ['foo'],
      markdownHint: '-',
      icon: 'list',
      inTypeMenu: true,
    },
    {
      id: 'orderedList',
      label: '列表有序',
      keywords: ['ol'],
      markdownHint: '1.',
      icon: 'list-ordered',
      inTypeMenu: true,
    },
    {
      id: 'taskList',
      label: '任务',
      keywords: ['列表'],
      markdownHint: '[]',
      icon: 'list-checks',
      inTypeMenu: true,
    },
  ]
  const result = filterBlocks(sample, '列表')
  assert.deepEqual(
    result.map((i) => i.id),
    ['orderedList', 'taskList', 'bulletList'],
  )
})

test('filterBlocks never mutates input array', () => {
  const input = [...BLOCK_CATALOG]
  const snapshot = input.map((i) => i.id)
  filterBlocks(input, 'code')
  assert.deepEqual(
    input.map((i) => i.id),
    snapshot,
  )
})
