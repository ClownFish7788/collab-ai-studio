import type { AnyExtension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Collaboration from '@tiptap/extension-collaboration'
import { TextStyle } from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import type { LiveblocksYjsProvider } from '@liveblocks/yjs'
import type * as Y from 'yjs'
import { CustomCursor } from '@/components/Editor/extensions/CustomCursor/CustomCursor'
import '@/components/Editor/extensions/CustomCursor/CustomCursor.css'
import { TitleBridge } from './TitleBridge'
import { SlashCommand } from './SlashCommand/SlashCommand'

type Awareness = LiveblocksYjsProvider['awareness']

export interface EditorExtensionOptions {
  doc: Y.Doc
  cursor: { awareness: Awareness; user: { name: string; color: string } } | null
  onExitTop: () => void
}

export function createEditorExtensions(o: EditorExtensionOptions): AnyExtension[] {
  return [
    StarterKit.configure({
      undoRedo: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
      },
    }),
    Collaboration.configure({
      document: o.doc,
      field: 'tiptap-content',
    }),
    TextStyle,
    FontFamily,
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === 'heading'
          ? `标题 ${String(node.attrs.level)}`
          : '输入 / 唤起命令…',
      showOnlyCurrent: true,
    }),
    SlashCommand,
    TitleBridge.configure({
      onExitTop: o.onExitTop,
    }),
    ...(o.cursor ? [CustomCursor.configure(o.cursor)] : []),
  ]
}
