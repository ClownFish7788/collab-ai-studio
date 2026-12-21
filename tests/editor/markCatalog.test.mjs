import test from 'node:test'
import assert from 'node:assert/strict'
import { MARK_CATALOG, formatShortcut } from '../../src/components/Editor/marks/markCatalog.ts'

test('MARK_CATALOG has unique mark ids and expected order', () => {
  const ids = MARK_CATALOG.map((item) => item.id)
  assert.deepEqual(ids, ['bold', 'italic', 'underline', 'strike', 'code'])
  assert.equal(new Set(ids).size, MARK_CATALOG.length)
})

test('formatShortcut formats mac shortcuts with symbols', () => {
  assert.equal(formatShortcut({ key: 'B', mod: true, shift: false }, 'mac'), '⌘B')
  assert.equal(formatShortcut({ key: 'S', mod: true, shift: true }, 'mac'), '⌘⇧S')
})

test('formatShortcut formats other platform shortcuts with Ctrl and Shift', () => {
  assert.equal(formatShortcut({ key: 'S', mod: true, shift: true }, 'other'), 'Ctrl+Shift+S')
  assert.equal(formatShortcut({ key: 'B', mod: true, shift: false }, 'other'), 'Ctrl+B')
})

test('formatShortcut always uppercases lowercase key', () => {
  assert.equal(formatShortcut({ key: 'e', mod: true, shift: false }, 'mac'), '⌘E')
  assert.equal(formatShortcut({ key: 'u', mod: true, shift: false }, 'other'), 'Ctrl+U')
})
