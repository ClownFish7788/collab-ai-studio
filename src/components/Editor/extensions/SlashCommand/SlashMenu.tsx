'use client'

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import classNames from 'classnames'
import type { BlockCatalogItem } from '../../blocks/blockCatalog'
import BlockIcon from '../../blocks/BlockIcon'
import { nextIndex } from '../../logic/listNavigation'
import styles from './SlashMenu.module.scss'

export interface SlashMenuHandle {
  onKeyDown(event: KeyboardEvent): boolean
}

export interface SlashMenuProps {
  items: readonly BlockCatalogItem[]
  command: (item: BlockCatalogItem) => void
  onClose?: () => void
}

const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuProps>(function SlashMenu(
  { items, command, onClose },
  ref,
) {
  const [selection, setSelection] = useState<{
    items: readonly BlockCatalogItem[]
    index: number
  }>({ items, index: 0 })
  const listRef = useRef<HTMLDivElement | null>(null)

  const selectedIndex =
    selection.items === items && items.length > 0
      ? Math.min(selection.index, items.length - 1)
      : 0

  useEffect(() => {
    if (items.length === 0) return
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${selectedIndex}"]`,
    )
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex, items.length])

  useImperativeHandle(
    ref,
    () => ({
      onKeyDown(event: KeyboardEvent): boolean {
        if (event.isComposing || event.keyCode === 229) {
          return false
        }
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          if (items.length > 0) {
            setSelection({
              items,
              index: nextIndex(selectedIndex, 1, items.length),
            })
          }
          return true
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          if (items.length > 0) {
            setSelection({
              items,
              index: nextIndex(selectedIndex, -1, items.length),
            })
          }
          return true
        }
        if (event.key === 'Enter') {
          const target = items[selectedIndex]
          if (!target) {
            return false
          }
          event.preventDefault()
          command(target)
          return true
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose?.()
          return true
        }
        return false
      },
    }),
    [items, selectedIndex, command, onClose],
  )

  return (
    <div
      data-testid="slash-menu"
      className={styles.menu}
      onMouseDown={(e) => e.preventDefault()}
    >
      {items.length === 0 ? (
        <div data-testid="slash-empty" className={styles.empty}>
          无匹配项
        </div>
      ) : (
        <div ref={listRef} className={styles.list} role="listbox">
          {items.map((item, index) => {
            const active = index === selectedIndex
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                data-index={index}
                data-testid={`slash-item-${item.id}`}
                className={classNames(styles.item, active && styles.active)}
                onMouseEnter={() => {
                  if (selectedIndex !== index) {
                    setSelection({ items, index })
                  }
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => command(item)}
              >
                <span className={styles.itemMain}>
                  <BlockIcon icon={item.icon} size={16} />
                  <span className={styles.itemLabel}>{item.label}</span>
                </span>
                {item.markdownHint && (
                  <span className={styles.itemHint}>{item.markdownHint}</span>
                )}
              </button>
            )
          })}
        </div>
      )}
      <div className={styles.footer}>↑↓ 选择 · Enter 确认 · Esc 关闭</div>
    </div>
  )
})

export default SlashMenu
