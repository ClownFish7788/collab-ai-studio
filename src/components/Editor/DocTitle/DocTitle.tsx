'use client'

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import { resolveTitleKey, sanitizeTitle } from '../logic/titleKeyboard'
import styles from './DocTitle.module.scss'

export interface DocTitleHandle {
  focusEnd(): void
}

export interface DocTitleProps {
  value: string
  onChange: (next: string) => void
  onFocusBody: () => void
  readOnly?: boolean
}

const DocTitle = forwardRef<DocTitleHandle, DocTitleProps>(function DocTitle(
  { value, onChange, onFocusBody, readOnly = false },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const composingRef = useRef(false)

  const syncHeight = useCallback(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])

  useLayoutEffect(() => {
    syncHeight()
  }, [value, syncHeight])

  useEffect(() => {
    const el = textareaRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let prevWidth = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== prevWidth) {
        prevWidth = el.clientWidth
        syncHeight()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [syncHeight])

  useImperativeHandle(
    ref,
    () => ({
      focusEnd() {
        const el = textareaRef.current
        if (!el) return
        el.focus()
        const len = el.value.length
        el.setSelectionRange(len, len)
      },
    }),
    [],
  )

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(sanitizeTitle(e.target.value))
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    const caretAtEnd =
      el.selectionStart === el.value.length && el.selectionEnd === el.value.length
    const isComposing =
      composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229

    const action = resolveTitleKey({
      key: e.key,
      shiftKey: e.shiftKey,
      isComposing,
      caretAtEnd,
    })

    if (action === 'focusBody') {
      e.preventDefault()
      if (e.key === 'Enter') {
        let done = false
        const run = () => {
          if (done) return
          done = true
          window.removeEventListener('keyup', handleKeyUp, true)
          window.clearTimeout(timer)
          onFocusBody()
        }
        const handleKeyUp = (ev: globalThis.KeyboardEvent) => {
          if (ev.key === 'Enter') {
            ev.preventDefault()
            run()
          }
        }
        const timer = window.setTimeout(run, 50)
        window.addEventListener('keyup', handleKeyUp, true)
      } else {
        onFocusBody()
      }
    }
  }

  return (
    <textarea
      ref={textareaRef}
      rows={1}
      value={value}
      readOnly={readOnly}
      placeholder="无标题"
      data-testid="doc-title"
      className={styles.title}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onCompositionStart={() => {
        composingRef.current = true
      }}
      onCompositionEnd={() => {
        composingRef.current = false
      }}
    />
  )
})

export default DocTitle
