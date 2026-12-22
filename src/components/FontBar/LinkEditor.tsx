'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import classNames from 'classnames'
import { normalizeHref } from '@/components/Editor/logic/link'
import styles from './FontBar.module.scss'

export interface LinkEditorProps {
  initialHref: string
  hasActiveLink: boolean
  onSubmit: (href: string) => void
  onRemove: () => void
  onCancel: () => void
}

export default function LinkEditor({
  initialHref,
  hasActiveLink,
  onSubmit,
  onRemove,
  onCancel,
}: LinkEditorProps) {
  const [value, setValue] = useState(initialHref)
  const [hasError, setHasError] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.focus()
    el.select()
  }, [])

  const trySubmit = () => {
    const normalized = normalizeHref(value)
    if (normalized === null) {
      setHasError(true)
      return
    }
    onSubmit(normalized)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      const normalized = normalizeHref(value)
      if (normalized === null) {
        setHasError(true)
        return
      }
      window.setTimeout(() => {
        onSubmit(normalized)
      }, 0)
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onCancel()
    }
  }

  return (
    <div className={styles.linkEditor}>
      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder="输入链接地址…"
        aria-invalid={hasError}
        data-testid="bubble-link-input"
        className={classNames(styles.linkInput, hasError && styles.linkInputError)}
        onChange={(e) => {
          setValue(e.target.value)
          if (hasError) {
            setHasError(false)
          }
        }}
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        title="确认链接"
        className={styles.iconBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={trySubmit}
      >
        <Check size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {hasActiveLink && (
        <button
          type="button"
          title="移除链接"
          data-testid="bubble-link-remove"
          className={styles.iconBtn}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onRemove}
        >
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        title="取消"
        className={styles.iconBtn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onCancel}
      >
        <X size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  )
}
