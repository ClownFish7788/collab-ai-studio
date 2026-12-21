import { Extension } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'
import { resolveBodyKey } from '../logic/titleKeyboard'

export interface TitleBridgeOptions {
  onExitTop: () => void
}

function isPlainEmptyDoc(doc: {
  childCount: number
  firstChild: { type: { name: string }; content: { size: number } } | null
}): boolean {
  return (
    doc.childCount === 1 &&
    doc.firstChild !== null &&
    doc.firstChild.type.name === 'paragraph' &&
    doc.firstChild.content.size === 0
  )
}

export const TitleBridge = Extension.create<TitleBridgeOptions>({
  name: 'titleBridge',

  addOptions() {
    return {
      onExitTop: () => {},
    }
  },

  addKeyboardShortcuts() {
    const handleKey = (key: 'ArrowUp' | 'Backspace') => {
      const { state, view } = this.editor
      const startPos = Selection.atStart(state.doc).from
      const action = resolveBodyKey({
        key,
        isComposing: view.composing,
        selectionEmpty: state.selection.empty,
        atDocStart: state.selection.from === startPos,
        docEmpty: isPlainEmptyDoc(state.doc),
      })

      if (action === 'focusTitle') {
        this.options.onExitTop()
        return true
      }
      return false
    }

    return {
      ArrowUp: () => handleKey('ArrowUp'),
      Backspace: () => handleKey('Backspace'),
    }
  },
})
