export type MarkId = 'bold' | 'italic' | 'underline' | 'strike' | 'code'

export interface Shortcut {
  key: string
  mod: boolean
  shift: boolean
}

export interface MarkCatalogItem {
  id: MarkId
  label: string
  shortcut: Shortcut
}

export const MARK_CATALOG: readonly MarkCatalogItem[] = [
  { id: 'bold', label: '加粗', shortcut: { key: 'B', mod: true, shift: false } },
  { id: 'italic', label: '斜体', shortcut: { key: 'I', mod: true, shift: false } },
  { id: 'underline', label: '下划线', shortcut: { key: 'U', mod: true, shift: false } },
  { id: 'strike', label: '删除线', shortcut: { key: 'S', mod: true, shift: true } },
  { id: 'code', label: '行内代码', shortcut: { key: 'E', mod: true, shift: false } },
]

export function formatShortcut(s: Shortcut, platform: 'mac' | 'other'): string {
  const upperKey = s.key.toUpperCase()
  if (platform === 'mac') {
    return `${s.mod ? '⌘' : ''}${s.shift ? '⇧' : ''}${upperKey}`
  }
  const parts: string[] = []
  if (s.mod) parts.push('Ctrl')
  if (s.shift) parts.push('Shift')
  parts.push(upperKey)
  return parts.join('+')
}
