export interface TitleKeyInput {
  key: string
  shiftKey: boolean
  isComposing: boolean
  caretAtEnd: boolean
}

export function resolveTitleKey(e: TitleKeyInput): 'focusBody' | 'none' {
  if (e.isComposing) {
    return 'none'
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    return 'focusBody'
  }
  if (e.key === 'ArrowDown' && e.caretAtEnd) {
    return 'focusBody'
  }
  return 'none'
}

export interface BodyKeyInput {
  key: string
  isComposing: boolean
  selectionEmpty: boolean
  atDocStart: boolean
  docEmpty: boolean
}

export function resolveBodyKey(e: BodyKeyInput): 'focusTitle' | 'none' {
  if (e.isComposing) {
    return 'none'
  }
  if (e.key === 'ArrowUp' && e.atDocStart && e.selectionEmpty) {
    return 'focusTitle'
  }
  if (e.key === 'Backspace' && e.docEmpty) {
    return 'focusTitle'
  }
  return 'none'
}

export function sanitizeTitle(raw: string): string {
  return raw.replace(/\r\n|\r|\n/g, ' ')
}
