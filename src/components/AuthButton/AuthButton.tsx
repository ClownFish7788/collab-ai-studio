'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { signIn, signOut } from 'next-auth/react'
import classNames from 'classnames'
import { Loader2, LogOut } from 'lucide-react'
import { resolveAuthCallbackUrl } from '@/utils/auth/authFlow'
import { useUserStore } from '@/app/store/useUserStore'
import { toast } from '@/components/Toast'
import styles from './AuthButton.module.scss'

interface LoginButtonProps {
  callbackUrl?: string
  label?: string
  className?: string
}

interface LogoutButtonProps {
  callbackUrl?: string
  className?: string
}

const GitHubMark = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={styles.icon}
  >
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
  </svg>
)

export const LoginButton = ({
  callbackUrl,
  label,
  className,
}: LoginButtonProps) => {
  const pathname = usePathname()
  const inFlightRef = useRef(false)
  const [isPending, setIsPending] = useState(false)

  // 从 GitHub 授权页通过浏览器后退返回 bfcache 时重置防连点锁
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        inFlightRef.current = false
        setIsPending(false)
      }
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  const handleLogin = async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    setIsPending(true)

    const targetUrl =
      callbackUrl ??
      resolveAuthCallbackUrl(
        pathname,
        typeof window !== 'undefined' ? window.location.search : '',
      )

    try {
      const result = await signIn('github', { callbackUrl: targetUrl })
      if (result?.error) {
        inFlightRef.current = false
        setIsPending(false)
        toast.show('无法发起 GitHub 登录，请检查网络连接后重试')
      }
    } catch {
      inFlightRef.current = false
      setIsPending(false)
      toast.show('无法发起 GitHub 登录，请检查网络连接后重试')
    }
  }

  return (
    <button
      type="button"
      className={classNames(styles.primaryButton, className)}
      onClick={handleLogin}
      disabled={isPending}
      aria-busy={isPending}
    >
      {isPending ? (
        <Loader2 size={16} className={styles.spinner} aria-hidden />
      ) : (
        <GitHubMark />
      )}
      <span>{isPending ? '正在跳转至 GitHub 授权…' : (label ?? '使用 GitHub 登录')}</span>
    </button>
  )
}

export const LogoutButton = ({ callbackUrl, className }: LogoutButtonProps) => {
  const resetUser = useUserStore((state) => state.resetUser)
  const inFlightRef = useRef(false)
  const [isPending, setIsPending] = useState(false)

  const handleLogout = async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    setIsPending(true)
    resetUser()

    try {
      await signOut({ callbackUrl: callbackUrl ?? '/workspace' })
    } catch {
      inFlightRef.current = false
      setIsPending(false)
      toast.show('退出登录失败，请稍后重试')
    }
  }

  return (
    <button
      type="button"
      className={classNames(styles.secondaryButton, className)}
      onClick={handleLogout}
      disabled={isPending}
      aria-busy={isPending}
    >
      {isPending ? (
        <Loader2 size={15} className={styles.spinner} aria-hidden />
      ) : (
        <LogOut size={15} className={styles.icon} aria-hidden />
      )}
      <span>{isPending ? '正在退出…' : '退出登录'}</span>
    </button>
  )
}
