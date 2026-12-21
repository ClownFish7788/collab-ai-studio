import type { ChainedCommands, Editor } from '@tiptap/react'
import type { MarkId } from './markCatalog'

export const MARK_ACTIONS: Record<
  MarkId,
  {
    toggle(chain: ChainedCommands): ChainedCommands
    isActive(editor: Editor): boolean
  }
> = {
  bold: {
    toggle: (chain) => chain.toggleBold(),
    isActive: (editor) => editor.isActive('bold'),
  },
  italic: {
    toggle: (chain) => chain.toggleItalic(),
    isActive: (editor) => editor.isActive('italic'),
  },
  underline: {
    toggle: (chain) => chain.toggleUnderline(),
    isActive: (editor) => editor.isActive('underline'),
  },
  strike: {
    toggle: (chain) => chain.toggleStrike(),
    isActive: (editor) => editor.isActive('strike'),
  },
  code: {
    toggle: (chain) => chain.toggleCode(),
    isActive: (editor) => editor.isActive('code'),
  },
}
