import { Extension } from '@tiptap/core'
import { ReactRenderer } from '@tiptap/react'
import { PluginKey } from '@tiptap/pm/state'
import Suggestion, {
  exitSuggestion,
  type SuggestionProps,
} from '@tiptap/suggestion'
import { computePosition, flip, offset, shift } from '@floating-ui/dom'
import {
  BLOCK_CATALOG,
  filterBlocks,
  type BlockCatalogItem,
} from '../../blocks/blockCatalog'
import { BLOCK_ACTIONS } from '../../blocks/blockActions'
import SlashMenu, {
  type SlashMenuHandle,
  type SlashMenuProps,
} from './SlashMenu'

const slashCommandPluginKey = new PluginKey('slashCommand')

export const SlashCommand = Extension.create({
  name: 'slashCommand',

  addProseMirrorPlugins() {
    return [
      Suggestion<BlockCatalogItem, BlockCatalogItem>({
        pluginKey: slashCommandPluginKey,
        editor: this.editor,
        char: '/',
        allow: ({ editor, state, range }) => {
          if (!editor.isEditable) {
            return false
          }
          const $from = state.doc.resolve(range.from)
          if ($from.parent.type.name === 'codeBlock') {
            return false
          }
          return !editor.isActive('codeBlock')
        },
        shouldShow: ({ transaction }) => !transaction.getMeta('y-sync$'),
        items: ({ query }) => filterBlocks(BLOCK_CATALOG, query),
        command: ({ editor, range, props: item }) => {
          BLOCK_ACTIONS[item.id]
            .apply(editor.chain().focus().deleteRange(range))
            .run()
        },
        render: () => {
          let component: ReactRenderer<SlashMenuHandle, SlashMenuProps> | null =
            null
          let latestClientRect: (() => DOMRect | null) | null | undefined = null
          let latestCommand: ((item: BlockCatalogItem) => void) | null = null
          let executed = false
          let cleanupListeners: (() => void) | null = null

          const executeOnce = (item: BlockCatalogItem) => {
            if (executed) {
              return
            }
            executed = true
            latestCommand?.(item)
          }

          const updatePosition = () => {
            if (!component || component.destroyed || !latestClientRect) {
              return
            }
            const rect = latestClientRect()
            if (!rect) {
              return
            }
            const floatingEl = component.element
            void computePosition(
              {
                getBoundingClientRect: () => latestClientRect?.() ?? rect,
              },
              floatingEl,
              {
                strategy: 'fixed',
                placement: 'bottom-start',
                middleware: [
                  offset(6),
                  flip({ padding: 8 }),
                  shift({ padding: 8 }),
                ],
              },
            ).then(({ x, y }) => {
              if (!component || component.destroyed) {
                return
              }
              floatingEl.style.left = `${x}px`
              floatingEl.style.top = `${y}px`
              floatingEl.style.visibility = 'visible'
            })
          }

          const teardown = () => {
            cleanupListeners?.()
            cleanupListeners = null
            latestClientRect = null
            latestCommand = null
            if (component) {
              component.element.remove()
              component.destroy()
              component = null
            }
          }

          return {
            onStart: (
              props: SuggestionProps<BlockCatalogItem, BlockCatalogItem>,
            ) => {
              teardown()
              executed = false
              latestClientRect = props.clientRect
              latestCommand = props.command

              const closeMenu = () => {
                exitSuggestion(props.editor.view, slashCommandPluginKey)
              }

              component = new ReactRenderer<SlashMenuHandle, SlashMenuProps>(
                SlashMenu,
                {
                  props: {
                    items: props.items,
                    command: executeOnce,
                    onClose: closeMenu,
                  },
                  editor: props.editor,
                },
              )

              const el = component.element
              el.style.position = 'fixed'
              el.style.zIndex = '100'
              el.style.top = '0px'
              el.style.left = '0px'
              el.style.visibility = 'hidden'
              document.body.appendChild(el)

              const handleReposition = () => {
                updatePosition()
              }
              const handleOutsideMouseDown = (event: MouseEvent) => {
                const target = event.target as Node | null
                if (target && el.contains(target)) {
                  return
                }
                closeMenu()
              }

              document.addEventListener('scroll', handleReposition, true)
              window.addEventListener('resize', handleReposition)
              document.addEventListener('mousedown', handleOutsideMouseDown)

              cleanupListeners = () => {
                document.removeEventListener('scroll', handleReposition, true)
                window.removeEventListener('resize', handleReposition)
                document.removeEventListener(
                  'mousedown',
                  handleOutsideMouseDown,
                )
              }

              updatePosition()
            },

            onUpdate: (
              props: SuggestionProps<BlockCatalogItem, BlockCatalogItem>,
            ) => {
              latestClientRect = props.clientRect
              latestCommand = props.command
              component?.updateProps({
                items: props.items,
                command: executeOnce,
                onClose: () => {
                  exitSuggestion(props.editor.view, slashCommandPluginKey)
                },
              })
              updatePosition()
            },

            onKeyDown: (keyProps) => {
              if (keyProps.event.key === 'Escape') {
                return false
              }
              return component?.ref?.onKeyDown(keyProps.event) ?? false
            },

            onExit: () => {
              teardown()
            },
          }
        },
      }),
    ]
  },
})
