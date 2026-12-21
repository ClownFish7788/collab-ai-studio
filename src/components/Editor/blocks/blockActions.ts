import type { ChainedCommands, Editor } from '@tiptap/react'
import type {} from '@tiptap/extension-list'
import type { BlockId } from './blockCatalog'

export interface BlockAction {
  apply(chain: ChainedCommands): ChainedCommands
  isActive(editor: Editor): boolean
}

export const BLOCK_ACTIONS: Record<BlockId, BlockAction> = {
  paragraph: {
    apply: (chain) => chain.setParagraph(),
    isActive: (editor) =>
      editor.isActive('paragraph') &&
      !editor.isActive('bulletList') &&
      !editor.isActive('orderedList') &&
      !editor.isActive('taskList') &&
      !editor.isActive('blockquote') &&
      !editor.isActive('codeBlock'),
  },
  heading1: {
    apply: (chain) => chain.setHeading({ level: 1 }),
    isActive: (editor) => editor.isActive('heading', { level: 1 }),
  },
  heading2: {
    apply: (chain) => chain.setHeading({ level: 2 }),
    isActive: (editor) => editor.isActive('heading', { level: 2 }),
  },
  heading3: {
    apply: (chain) => chain.setHeading({ level: 3 }),
    isActive: (editor) => editor.isActive('heading', { level: 3 }),
  },
  bulletList: {
    apply: (chain) => chain.toggleBulletList(),
    isActive: (editor) => editor.isActive('bulletList'),
  },
  orderedList: {
    apply: (chain) => chain.toggleOrderedList(),
    isActive: (editor) => editor.isActive('orderedList'),
  },
  taskList: {
    apply: (chain) => chain.toggleTaskList(),
    isActive: (editor) => editor.isActive('taskList'),
  },
  blockquote: {
    apply: (chain) => chain.toggleBlockquote(),
    isActive: (editor) => editor.isActive('blockquote'),
  },
  codeBlock: {
    apply: (chain) => chain.toggleCodeBlock(),
    isActive: (editor) => editor.isActive('codeBlock'),
  },
  horizontalRule: {
    apply: (chain) => chain.setHorizontalRule(),
    isActive: (editor) => editor.isActive('horizontalRule'),
  },
}
