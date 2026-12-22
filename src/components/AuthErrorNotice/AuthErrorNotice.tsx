'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import LoginModal from '@/components/Modal/LoginModal/LoginModal'
import { AUTH_ERROR_QUERY_KEYS } from '@/utils/auth/authFlow'

/**
 * 监听 OAuth 回跳 URL 中的 ?error= 参数，清理地址栏并弹出统一错误引导登录框。
 */
export const AuthErrorNotice = () => {
  const pathname = usePathname()
  const [activeError, setActiveError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const rawError = params.get('error')?.trim()
    if (!rawError) return

    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return

      const currentParams = new URLSearchParams(window.location.search)
      const currentError = currentParams.get('error')?.trim()
      if (!currentError) return

      for (const key of AUTH_ERROR_QUERY_KEYS) {
        currentParams.delete(key)
      }
      const remaining = currentParams.toString()
      const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`
      window.history.replaceState(null, '', cleanUrl)
      setActiveError(currentError)
    })

    return () => {
      cancelled = true
    }
  }, [pathname])

  return (
    <LoginModal
      isOpen={Boolean(activeError)}
      errorCode={activeError}
      closeFn={() => setActiveError(null)}
    />
  )
}
