'use client'

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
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
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null)
  const pendingEnterRef = useRef(false)

  const selectedIndex =
    selection.items === items && items.length > 0
      ? Math.min(selection.index, items.length - 1)
      : 0

  const liveRef = useRef({ items, selectedIndex, command, onClose })
  useLayoutEffect(() => {
    liveRef.current = { items, selectedIndex, command, onClose }
  }, [items, selectedIndex, command, onClose])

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
        const current = liveRef.current
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          if (current.items.length > 0) {
            const next = nextIndex(
              current.selectedIndex,
              1,
              current.items.length,
            )
            current.selectedIndex = next
            setSelection({
              items: current.items,
              index: next,
            })
          }
          return true
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          if (current.items.length > 0) {
            const next = nextIndex(
              current.selectedIndex,
              -1,
              current.items.length,
            )
            current.selectedIndex = next
            setSelection({
              items: current.items,
              index: next,
            })
          }
          return true
        }
        if (event.key === 'Enter') {
          const target = current.items[current.selectedIndex]
          if (!target) {
            return false
          }
          event.preventDefault()
          if (pendingEnterRef.current) {
            return true
          }
          pendingEnterRef.current = true
          let done = false
          const run = () => {
            if (done) return
            done = true
            pendingEnterRef.current = false
            window.removeEventListener('keyup', handleKeyUp, true)
            window.clearTimeout(timer)
            liveRef.current.command(target)
          }
          const handleKeyUp = (ev: globalThis.KeyboardEvent) => {
            if (ev.key === 'Enter') {
              ev.preventDefault()
              run()
            }
          }
          const timer = window.setTimeout(run, 50)
          window.addEventListener('keyup', handleKeyUp, true)
          return true
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          current.onClose?.()
          return true
        }
        return false
      },
    }),
    [],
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
                onMouseMove={(e) => {
                  const prev = lastMousePosRef.current
                  lastMousePosRef.current = { x: e.clientX, y: e.clientY }
                  if (!prev || (prev.x === e.clientX && prev.y === e.clientY)) {
                    return
                  }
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
