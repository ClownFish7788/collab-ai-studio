const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])
const SCHEME_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*):/
const WHITESPACE_OR_CONTROL_PATTERN = /[\s\u0000-\u001f\u007f]/

export function normalizeHref(input: string): string | null {
  const trimmed = input.trim()
  if (trimmed === '') {
    return null
  }
  if (WHITESPACE_OR_CONTROL_PATTERN.test(trimmed)) {
    return null
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed
  }

  const schemeMatch = SCHEME_PATTERN.exec(trimmed)
  if (schemeMatch) {
    const protocol = `${schemeMatch[1].toLowerCase()}:`
    return ALLOWED_PROTOCOLS.has(protocol) ? trimmed : null
  }

  return `https://${trimmed}`
}
