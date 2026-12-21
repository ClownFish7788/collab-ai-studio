import type { AnyExtension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Collaboration from '@tiptap/extension-collaboration'
import { TextStyle } from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import type { LiveblocksYjsProvider } from '@liveblocks/yjs'
import type * as Y from 'yjs'
import { CustomCursor } from '@/components/Editor/extensions/CustomCursor/CustomCursor'
import '@/components/Editor/extensions/CustomCursor/CustomCursor.css'
import { TitleBridge } from './TitleBridge'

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
    TitleBridge.configure({
      onExitTop: o.onExitTop,
    }),
    ...(o.cursor ? [CustomCursor.configure(o.cursor)] : []),
  ]
}
