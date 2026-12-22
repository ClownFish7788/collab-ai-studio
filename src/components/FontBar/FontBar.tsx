'use client'

import { useEffect, useRef, useState } from 'react'
import classNames from 'classnames'
import { useEditorState, type Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  Italic,
  Link2,
  Strikethrough,
  Underline,
  type LucideIcon,
} from 'lucide-react'
import {
  BLOCK_CATALOG,
  type BlockId,
} from '@/components/Editor/blocks/blockCatalog'
import { BLOCK_ACTIONS } from '@/components/Editor/blocks/blockActions'
import BlockIcon from '@/components/Editor/blocks/BlockIcon'
import {
  MARK_CATALOG,
  formatShortcut,
  type MarkId,
} from '@/components/Editor/marks/markCatalog'
import { MARK_ACTIONS } from '@/components/Editor/marks/markActions'
import LinkEditor from './LinkEditor'
import styles from './FontBar.module.scss'

const MARK_ICONS: Record<MarkId, LucideIcon> = {
  bold: Bold,
  italic: Italic,
  underline: Underline,
  strike: Strikethrough,
  code: Code,
}

const TYPE_MENU_ITEMS = BLOCK_CATALOG.filter((item) => item.inTypeMenu)

function detectPlatform(): 'mac' | 'other' {
  if (typeof navigator === 'undefined') {
    return 'other'
  }
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? 'mac' : 'other'
}

const FontBar = ({ editor }: { editor: Editor | null }) => {
  const [isTypeOpen, setIsTypeOpen] = useState(false)
  const [isLinkEditing, setIsLinkEditing] = useState(false)
  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const platform = detectPlatform()

  const editorSnapshot = useEditorState({
    editor,
    selector: (ctx) => {
      const ed = ctx.editor
      if (!ed) {
        return null
      }

      const activeMarks: Record<MarkId, boolean> = {
        bold: MARK_ACTIONS.bold.isActive(ed),
        italic: MARK_ACTIONS.italic.isActive(ed),
        underline: MARK_ACTIONS.underline.isActive(ed),
        strike: MARK_ACTIONS.strike.isActive(ed),
        code: MARK_ACTIONS.code.isActive(ed),
      }

      let activeBlockId: BlockId = 'paragraph'
      for (const item of TYPE_MENU_ITEMS) {
        if (item.id !== 'paragraph' && BLOCK_ACTIONS[item.id].isActive(ed)) {
          activeBlockId = item.id
          break
        }
      }

      const isLinkActive = ed.isActive('link')
      const linkHref = isLinkActive
        ? String(ed.getAttributes('link').href ?? '')
        : ''

      return {
        activeMarks,
        activeBlockId,
        isLinkActive,
        linkHref,
      }
    },
  })

  useEffect(() => {
    if (!isTypeOpen && !isLinkEditing) {
      return
    }
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (target && toolbarRef.current?.contains(target)) {
        return
      }
      setIsTypeOpen(false)
      setIsLinkEditing(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [isTypeOpen, isLinkEditing])

  if (!editor || !editorSnapshot) {
    return null
  }

  const currentBlockItem =
    TYPE_MENU_ITEMS.find((item) => item.id === editorSnapshot.activeBlockId) ??
    TYPE_MENU_ITEMS[0]

  return (
    <BubbleMenu
      editor={editor}
      updateDelay={50}
      options={{
        placement: 'top',
        offset: 8,
        flip: true,
        shift: { padding: 8 },
        onHide: () => {
          setIsTypeOpen(false)
          setIsLinkEditing(false)
        },
      }}
      shouldShow={({ editor: currentEditor, element, view, state }) => {
        if (!currentEditor.isEditable) {
          return false
        }
        if (state.selection.empty) {
          return false
        }
        if (currentEditor.isActive('codeBlock')) {
          return false
        }
        return view.hasFocus() || element.contains(document.activeElement)
      }}
    >
      <div
        ref={toolbarRef}
        data-testid="bubble-menu"
        className={styles.toolbar}
      >
        {isLinkEditing ? (
          <LinkEditor
            initialHref={editorSnapshot.linkHref}
            hasActiveLink={editorSnapshot.isLinkActive}
            onSubmit={(href) => {
              editor
                .chain()
                .focus()
                .extendMarkRange('link')
                .setLink({ href })
                .run()
              setIsLinkEditing(false)
              window.setTimeout(() => {
                if (!editor.isDestroyed) {
                  editor.view.focus()
                }
              }, 0)
            }}
            onRemove={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run()
              setIsLinkEditing(false)
            }}
            onCancel={() => {
              setIsLinkEditing(false)
              editor.commands.focus()
            }}
          />
        ) : (
          <>
            <div className={styles.typeMenuWrapper}>
              <button
                type="button"
                data-testid="bubble-type-trigger"
                aria-expanded={isTypeOpen}
                className={classNames(
                  styles.typeTrigger,
                  isTypeOpen && styles.active,
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setIsTypeOpen((prev) => !prev)}
              >
                <span className={styles.typeTriggerLabel}>
                  {currentBlockItem.label}
                </span>
                <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>

              {isTypeOpen && (
                <div className={styles.typeDropdown} role="menu">
                  {TYPE_MENU_ITEMS.map((item) => {
                    const active = item.id === editorSnapshot.activeBlockId
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        data-testid={`bubble-type-item-${item.id}`}
                        className={classNames(
                          styles.typeOption,
                          active && styles.typeOptionActive,
                        )}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          BLOCK_ACTIONS[item.id]
                            .apply(editor.chain().focus())
                            .run()
                          setIsTypeOpen(false)
                        }}
                      >
                        <span className={styles.typeOptionMain}>
                          <BlockIcon icon={item.icon} size={16} />
                          <span>{item.label}</span>
                        </span>
                        {active && (
                          <Check
                            size={14}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <span className={styles.divider} aria-hidden="true" />

            {MARK_CATALOG.map((item) => {
              const Icon = MARK_ICONS[item.id]
              const active = editorSnapshot.activeMarks[item.id]
              const shortcutText = formatShortcut(item.shortcut, platform)
              return (
                <button
                  key={item.id}
                  type="button"
                  title={`${item.label} (${shortcutText})`}
                  aria-pressed={active}
                  data-testid={`bubble-btn-${item.id}`}
                  className={classNames(
                    styles.iconBtn,
                    active && styles.active,
                  )}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    MARK_ACTIONS[item.id]
                      .toggle(editor.chain().focus())
                      .run()
                  }}
                >
                  <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                </button>
              )
            })}

            <span className={styles.divider} aria-hidden="true" />

            <button
              type="button"
              title="链接"
              aria-pressed={editorSnapshot.isLinkActive}
              data-testid="bubble-link"
              className={classNames(
                styles.iconBtn,
                editorSnapshot.isLinkActive && styles.active,
              )}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setIsTypeOpen(false)
                setIsLinkEditing(true)
              }}
            >
              <Link2 size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </BubbleMenu>
  )
}

export default FontBar
