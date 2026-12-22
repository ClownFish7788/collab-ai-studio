'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import classNames from 'classnames'
import { AlertCircle, LockKeyhole, X } from 'lucide-react'
import Modal from '../Modal'
import styles from './LoginModal.module.scss'
import { LoginButton } from '@/components/AuthButton/AuthButton'
import {
  mapAuthErrorMessage,
  resolveAuthCallbackUrl,
} from '@/utils/auth/authFlow'

interface LoginModalProps {
  isOpen: boolean
  closeFn: () => void
  errorCode?: string | null
}

const LoginModal = ({ isOpen, closeFn, errorCode }: LoginModalProps) => {
  const pathname = usePathname()
  const errorInfo = mapAuthErrorMessage(errorCode)
  const targetCallbackUrl = resolveAuthCallbackUrl(pathname, '')

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeFn()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, closeFn])

  return (
    <Modal isOpen={isOpen} closeFn={closeFn} shadow>
      <div
        className={styles.container}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
      >
        <div className={styles.headerRow}>
          <div
            className={classNames(
              styles.iconBadge,
              errorInfo && styles.iconBadgeError,
            )}
          >
            {errorInfo ? (
              <AlertCircle size={20} aria-hidden />
            ) : (
              <LockKeyhole size={20} aria-hidden />
            )}
          </div>
          <div className={styles.titleGroup}>
            <span className={styles.eyebrow}>
              {errorInfo ? '登录未完成' : '云端协作认证'}
            </span>
            <h2 id="login-modal-title" className={styles.title}>
              {errorInfo ? errorInfo.title : '登录工作区'}
            </h2>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={closeFn}
            aria-label="关闭登录弹窗"
            title="关闭 (Esc)"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <div className={styles.body}>
          {errorInfo ? (
            <div className={styles.errorBox} role="alert">
              {errorInfo.description}
            </div>
          ) : (
            <p className={styles.subtitle}>
              登录后可开启多人实时协同、权限管理与多设备云端同步；授权完成后将自动回到当前页面。
            </p>
          )}

          <div className={styles.returnPath}>
            <span>登录后回到</span>
            <code title={targetCallbackUrl}>{targetCallbackUrl}</code>
          </div>
        </div>

        <div className={styles.footer}>
          <LoginButton
            className={styles.primaryAction}
            callbackUrl={targetCallbackUrl}
            label={errorInfo ? '重新使用 GitHub 登录' : '使用 GitHub 登录'}
          />
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={closeFn}
          >
            暂不登录，继续本地编辑
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default LoginModal
