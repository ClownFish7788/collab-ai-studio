'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import classNames from 'classnames'
import {
  AlertCircle,
  ArrowLeft,
  FileQuestion,
  FileX2,
  FolderOpen,
  LogIn,
  RefreshCw,
} from 'lucide-react'
import { useUserStore } from '@/app/store/useUserStore'
import LoginModal from '../Modal/LoginModal/LoginModal'
import styles from './NotFound.module.scss'

interface NotFoundProps {
  variant?: 'not_found' | 'service_error'
  isAuthenticated?: boolean
  onRetry?: () => void
  isRetrying?: boolean
}

const NotFound = ({
  variant = 'not_found',
  isAuthenticated,
  onRetry,
  isRetrying = false,
}: NotFoundProps) => {
  const router = useRouter()
  const isLogin = useUserStore((state) => state.isLogin)
  const loggedIn = isAuthenticated ?? isLogin
  const [isLoginModal, setIsLoginModal] = useState(false)

  const isServiceError = variant === 'service_error'

  const copy = isServiceError
    ? {
        eyebrow: '云端连接异常',
        title: '云端房间校验暂时失败',
        description:
          '当前账号已登录，但连接云端权限服务时出现异常。请点击重试校验，或先返回工作区查看本地文档。',
      }
    : loggedIn
      ? {
          eyebrow: '访问受限或不存在',
          title: '无法打开该协作文档',
          description:
            '该文档不存在、已被拥有者删除，或当前登录账号不在该房间的协作者名单中。',
        }
      : {
          eyebrow: '需要云端权限',
          title: '本地未找到该文档',
          description:
            '这可能是一个云端协作房间链接。登录后可验证访问权限，也可以返回工作区继续本地创作。',
        }

  return (
    <div className={styles.container}>
      <section className={styles.card} aria-labelledby="not-found-title">
        <div className={styles.headerRow}>
          <div
            className={classNames(
              styles.iconBadge,
              isServiceError && styles.iconBadgeError,
            )}
          >
            {isServiceError ? (
              <AlertCircle size={20} aria-hidden />
            ) : loggedIn ? (
              <FileX2 size={20} aria-hidden />
            ) : (
              <FileQuestion size={20} aria-hidden />
            )}
          </div>
          <div className={styles.titleGroup}>
            <span className={styles.eyebrow}>{copy.eyebrow}</span>
            <h1 id="not-found-title" className={styles.title}>
              {copy.title}
            </h1>
          </div>
        </div>

        <p className={styles.description}>{copy.description}</p>

        <div className={styles.actions}>
          {isServiceError ? (
            <>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={onRetry}
                disabled={isRetrying}
              >
                <RefreshCw
                  size={15}
                  className={classNames(
                    styles.icon,
                    isRetrying && styles.spinner,
                  )}
                  aria-hidden
                />
                <span>重试校验</span>
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => router.push('/workspace')}
              >
                <ArrowLeft size={15} className={styles.icon} aria-hidden />
                <span>返回工作区</span>
              </button>
            </>
          ) : loggedIn ? (
            <>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => router.push('/workspace')}
              >
                <ArrowLeft size={15} className={styles.icon} aria-hidden />
                <span>返回工作区</span>
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => router.push('/workspace/all')}
              >
                <FolderOpen size={15} className={styles.icon} aria-hidden />
                <span>浏览全部文档</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => setIsLoginModal(true)}
              >
                <LogIn size={15} className={styles.icon} aria-hidden />
                <span>登录以查看云端文档</span>
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => router.push('/workspace')}
              >
                <ArrowLeft size={15} className={styles.icon} aria-hidden />
                <span>返回工作区</span>
              </button>
            </>
          )}
        </div>
      </section>

      {!isServiceError && !loggedIn && (
        <LoginModal
          isOpen={isLoginModal}
          closeFn={() => setIsLoginModal(false)}
        />
      )}
    </div>
  )
}

export default NotFound
