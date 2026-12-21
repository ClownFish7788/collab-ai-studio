import test from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveTitleKey,
  resolveBodyKey,
  sanitizeTitle,
} from '../../src/components/Editor/logic/titleKeyboard.ts'

test('title Enter without Shift focuses body', () => {
  assert.equal(
    resolveTitleKey({ key: 'Enter', shiftKey: false, isComposing: false, caretAtEnd: false }),
    'focusBody',
  )
})

test('title Shift+Enter returns none', () => {
  assert.equal(
    resolveTitleKey({ key: 'Enter', shiftKey: true, isComposing: false, caretAtEnd: true }),
    'none',
  )
})

test('title Enter while IME isComposing returns none', () => {
  assert.equal(
    resolveTitleKey({ key: 'Enter', shiftKey: false, isComposing: true, caretAtEnd: true }),
    'none',
  )
})

test('title ArrowDown focuses body only when caret is at end and not composing', () => {
  assert.equal(
    resolveTitleKey({ key: 'ArrowDown', shiftKey: false, isComposing: false, caretAtEnd: true }),
    'focusBody',
  )
  assert.equal(
    resolveTitleKey({ key: 'ArrowDown', shiftKey: false, isComposing: false, caretAtEnd: false }),
    'none',
  )
  assert.equal(
    resolveTitleKey({ key: 'ArrowDown', shiftKey: false, isComposing: true, caretAtEnd: true }),
    'none',
  )
})

test('body ArrowUp at doc start with empty selection focuses title', () => {
  assert.equal(
    resolveBodyKey({
      key: 'ArrowUp',
      isComposing: false,
      selectionEmpty: true,
      atDocStart: true,
      docEmpty: false,
    }),
    'focusTitle',
  )
})

test('body ArrowUp with non-empty selection or not at doc start returns none', () => {
  assert.equal(
    resolveBodyKey({
      key: 'ArrowUp',
      isComposing: false,
      selectionEmpty: false,
      atDocStart: true,
      docEmpty: false,
    }),
    'none',
  )
  assert.equal(
    resolveBodyKey({
      key: 'ArrowUp',
      isComposing: false,
      selectionEmpty: true,
      atDocStart: false,
      docEmpty: false,
    }),
    'none',
  )
})

test('body Backspace focuses title only when doc is empty', () => {
  assert.equal(
    resolveBodyKey({
      key: 'Backspace',
      isComposing: false,
      selectionEmpty: true,
      atDocStart: true,
      docEmpty: true,
    }),
    'focusTitle',
  )
  assert.equal(
    resolveBodyKey({
      key: 'Backspace',
      isComposing: false,
      selectionEmpty: true,
      atDocStart: true,
      docEmpty: false,
    }),
    'none',
  )
})

test('body keys while IME isComposing always return none', () => {
  assert.equal(
    resolveBodyKey({
      key: 'ArrowUp',
      isComposing: true,
      selectionEmpty: true,
      atDocStart: true,
      docEmpty: true,
    }),
    'none',
  )
  assert.equal(
    resolveBodyKey({
      key: 'Backspace',
      isComposing: true,
      selectionEmpty: true,
      atDocStart: true,
      docEmpty: true,
    }),
    'none',
  )
})

test('sanitizeTitle replaces LF and CRLF line breaks with a single space', () => {
  assert.equal(sanitizeTitle('第一行\n第二行'), '第一行 第二行')
  assert.equal(sanitizeTitle('第一行\r\n第二行\r\n第三行'), '第一行 第二行 第三行')
})
