import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeHref } from '../../src/components/Editor/logic/link.ts'

test('empty or whitespace-only input returns null', () => {
  assert.equal(normalizeHref(''), null)
  assert.equal(normalizeHref('   \t  '), null)
})

test('valid http and https URLs are returned trimmed as-is', () => {
  assert.equal(normalizeHref('https://a.com'), 'https://a.com')
  assert.equal(normalizeHref('  HTTP://example.com/path?x=1  '), 'HTTP://example.com/path?x=1')
})

test('bare domain or path without protocol prepends https://', () => {
  assert.equal(normalizeHref('a.com'), 'https://a.com')
  assert.equal(normalizeHref('example.com/a/b'), 'https://example.com/a/b')
})

test('mailto: links are allowed', () => {
  assert.equal(normalizeHref('mailto:x@y.z'), 'mailto:x@y.z')
  assert.equal(normalizeHref('MAILTO:user@example.com'), 'MAILTO:user@example.com')
})

test('relative links starting with / or # are returned as-is', () => {
  assert.equal(normalizeHref('/docs/intro'), '/docs/intro')
  assert.equal(normalizeHref('#heading-1'), '#heading-1')
})

test('javascript: protocol is rejected', () => {
  assert.equal(normalizeHref('javascript:alert(1)'), null)
})

test('case variants of JavaScript: and vbscript: are rejected', () => {
  assert.equal(normalizeHref('JavaScript:alert(1)'), null)
  assert.equal(normalizeHref('VbScript:msgbox(1)'), null)
})

test('data: protocol is rejected', () => {
  assert.equal(normalizeHref('data:text/html,<script>alert(1)</script>'), null)
})

test('inputs containing internal whitespace are rejected', () => {
  assert.equal(normalizeHref('https://example.com/hello world'), null)
  assert.equal(normalizeHref('example .com'), null)
})
