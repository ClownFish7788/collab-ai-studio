export const AUTH_ERROR_QUERY_KEYS = ['error'] as const

export interface AuthErrorInfo {
  code: string
  title: string
  description: string
}

export type SessionStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface RawSessionUser {
  id?: string | null
  name?: string | null
  email?: string | null
  image?: string | null
}

export type UserSyncAction =
  | { type: 'noop' }
  | { type: 'reset' }
  | {
      type: 'set'
      user: {
        id: string
        name: string
        email: string
        image: string
      }
    }

/**
 * 解析并校验登录后的回跳路径，防止开放重定向并剔除残留的错误查询参数。
 */
export function resolveAuthCallbackUrl(
  pathname: string | null | undefined,
  search = '',
): string {
  if (
    !pathname ||
    typeof pathname !== 'string' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname === '/' ||
    pathname.startsWith('/api/')
  ) {
    return '/workspace'
  }

  const normalizedSearch = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(normalizedSearch)
  for (const key of AUTH_ERROR_QUERY_KEYS) {
    params.delete(key)
  }

  const remaining = params.toString()
  return remaining ? `${pathname}?${remaining}` : pathname
}

/**
 * 将 NextAuth 回跳 query 中的错误码映射为可操作的中文提示。
 */
export function mapAuthErrorMessage(
  errorCode: string | null | undefined,
): AuthErrorInfo | null {
  if (!errorCode || !errorCode.trim()) {
    return null
  }

  const code = errorCode.trim()

  switch (code) {
    case 'OAuthCallback':
    case 'OAuthSignin':
      return {
        code,
        title: 'GitHub 授权连接超时或状态失效',
        description:
          '与 GitHub 交换令牌时网络中断，或重复点击导致授权校验参数过期。残留参数已自动清理，可直接重新登录。',
      }
    case 'Callback':
    case 'OAuthCreateAccount':
      return {
        code,
        title: '账户存储服务暂未就绪',
        description:
          'GitHub 授权已返回，但服务端数据库读写异常。请检查服务端数据库连接状态后重试。',
      }
    case 'OAuthAccountNotLinked':
      return {
        code,
        title: '该邮箱已关联其他登录方式',
        description:
          '当前 GitHub 账号邮箱与已有账户冲突，请使用原关联账号登录。',
      }
    case 'AccessDenied':
      return {
        code,
        title: '已取消 GitHub 授权',
        description:
          '未完成 GitHub 授权确认，你仍可继续本地离线编辑或随时重新登录。',
      }
    case 'Configuration':
      return {
        code,
        title: '服务端登录配置异常',
        description:
          'OAuth 环境变量或回调地址配置不完整，请检查服务端配置。',
      }
    default:
      return {
        code,
        title: '登录未能完成',
        description: '登录过程中出现异常，请稍后重试或继续使用本地编辑模式。',
      }
  }
}

/**
 * 根据 NextAuth 会话状态计算前端用户 store 同步动作，避免 loading 阶段误重置。
 */
export function deriveUserSyncAction(
  status: SessionStatus,
  user?: RawSessionUser | null,
): UserSyncAction {
  if (status === 'loading') {
    return { type: 'noop' }
  }

  if (
    status === 'authenticated' &&
    user &&
    Boolean(user.id || user.name || user.email)
  ) {
    return {
      type: 'set',
      user: {
        id: user.id ?? '',
        name: user.name ?? '',
        email: user.email ?? '',
        image: user.image ?? '',
      },
    }
  }

  return { type: 'reset' }
}
