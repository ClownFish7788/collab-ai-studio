import test from 'node:test'
import assert from 'node:assert/strict'
import { nextIndex } from '../../src/components/Editor/logic/listNavigation.ts'

test('moves down and wraps from last item back to 0', () => {
  assert.equal(nextIndex(0, 1, 4), 1)
  assert.equal(nextIndex(3, 1, 4), 0)
})

test('moves up and wraps from 0 to last item', () => {
  assert.equal(nextIndex(2, -1, 4), 1)
  assert.equal(nextIndex(0, -1, 4), 3)
})

test('returns -1 when length is 0', () => {
  assert.equal(nextIndex(0, 1, 0), -1)
  assert.equal(nextIndex(-1, -1, 0), -1)
})

test('when current is -1 and delta is 1, selects 0', () => {
  assert.equal(nextIndex(-1, 1, 5), 0)
})

test('when current is -1 and delta is -1, selects length - 1', () => {
  assert.equal(nextIndex(-1, -1, 5), 4)
})
