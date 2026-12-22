import https from 'node:https'

export const GITHUB_OAUTH_TIMEOUT_MS = 15_000

const TRANSIENT_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'EAI_AGAIN',
  'ENOTFOUND',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
  'ABORT_ERR',
])

const TRANSIENT_ERROR_NAMES = new Set(['TimeoutError', 'AbortError'])

const TRANSIENT_MESSAGE_SUBSTRINGS = [
  'outgoing request timed out',
  'socket hang up',
  'network socket disconnected',
  'econnreset',
  'etimedout',
  'fetch failed',
  '502',
  '503',
  '504',
]

const NON_TRANSIENT_OAUTH_INDICATORS = [
  'bad_verification_code',
  'incorrect_client_credentials',
  'redirect_uri_mismatch',
  'state mismatch',
  'state missing',
  'access_denied',
  'invalid_grant',
  'invalid_client',
]

const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504])

interface ErrorLike {
  code?: unknown
  name?: unknown
  message?: unknown
  error?: unknown
  error_description?: unknown
  status?: unknown
  statusCode?: unknown
  transient?: unknown
  cause?: unknown
}

export interface GithubEmailEntry {
  email?: unknown
  primary?: unknown
  verified?: unknown
}

/**
 * 创建短连接 HTTPS Agent，避免本地 TUN/Fake-IP 代理下长连接半关闭触发 ECONNRESET。
 */
export function createGithubHttpAgent(): https.Agent {
  return new https.Agent({ keepAlive: false })
}

function collectErrorChain(error: unknown, maxDepth = 4): unknown[] {
  const chain: unknown[] = []
  const visited = new Set<unknown>()
  let current: unknown = error

  for (let depth = 0; current !== null && current !== undefined && depth <= maxDepth; depth += 1) {
    if (visited.has(current)) break
    visited.add(current)
    chain.push(current)

    if (typeof current === 'object') {
      current = (current as ErrorLike).cause
    } else {
      break
    }
  }

  return chain
}

function hasNonTransientOAuthIndicator(node: unknown): boolean {
  if (typeof node === 'string') {
    const lower = node.toLowerCase()
    return NON_TRANSIENT_OAUTH_INDICATORS.some((indicator) => lower.includes(indicator))
  }
  if (typeof node !== 'object' || node === null) return false

  const record = node as ErrorLike
  const candidates = [record.message, record.error, record.error_description, record.code]
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const lower = candidate.toLowerCase()
      if (NON_TRANSIENT_OAUTH_INDICATORS.some((indicator) => lower.includes(indicator))) {
        return true
      }
    }
  }
  return false
}

function isTransientErrorNode(node: unknown): boolean {
  if (typeof node === 'string') {
    const lower = node.toLowerCase()
    return TRANSIENT_MESSAGE_SUBSTRINGS.some((substring) => lower.includes(substring))
  }
  if (typeof node !== 'object' || node === null) return false

  const record = node as ErrorLike
  if (record.transient === true) return true

  if (typeof record.status === 'number' && TRANSIENT_HTTP_STATUSES.has(record.status)) {
    return true
  }
  if (typeof record.statusCode === 'number' && TRANSIENT_HTTP_STATUSES.has(record.statusCode)) {
    return true
  }

  if (typeof record.code === 'string' && TRANSIENT_ERROR_CODES.has(record.code)) {
    return true
  }
  if (typeof record.name === 'string' && TRANSIENT_ERROR_NAMES.has(record.name)) {
    return true
  }

  if (typeof record.message === 'string') {
    const lower = record.message.toLowerCase()
    if (TRANSIENT_MESSAGE_SUBSTRINGS.some((substring) => lower.includes(substring))) {
      return true
    }
  }

  return false
}

/**
 * 判断错误是否为可重试的瞬态网络/代理/网关错误，同时显式排除 OAuth 协议与凭证错误。
 */
export function isTransientOAuthNetworkError(error: unknown): boolean {
  const chain = collectErrorChain(error, 4)
  if (chain.length === 0) return false

  for (const node of chain) {
    if (hasNonTransientOAuthIndicator(node)) {
      return false
    }
  }

  return chain.some((node) => isTransientErrorNode(node))
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 对瞬态网络错误执行线性退避重试；非瞬态错误会立即原样抛出。
 */
export async function withTransientRetry<T>(
  operation: () => Promise<T>,
  options?: {
    maxAttempts?: number
    baseDelayMs?: number
    sleepImpl?: (ms: number) => Promise<void>
  },
): Promise<T> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 3)
  const baseDelayMs = options?.baseDelayMs ?? 350
  const sleepImpl = options?.sleepImpl ?? defaultSleep

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      if (attempt >= maxAttempts || !isTransientOAuthNetworkError(error)) {
        throw error
      }
      await sleepImpl(baseDelayMs * attempt)
    }
  }
}

/**
 * 从 GitHub `/user/emails` 响应数组中按优先级挑选主邮箱。
 */
export function pickPrimaryGithubEmail(emails: unknown): string | null {
  if (!Array.isArray(emails) || emails.length === 0) {
    return null
  }

  const validEntries: Array<{ email: string; primary: boolean; verified: boolean }> = []
  for (const item of emails) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as GithubEmailEntry
    if (typeof entry.email !== 'string') continue
    const trimmed = entry.email.trim()
    if (!trimmed) continue
    validEntries.push({
      email: trimmed,
      primary: entry.primary === true,
      verified: entry.verified === true,
    })
  }

  if (validEntries.length === 0) {
    return null
  }

  const selected =
    validEntries.find((entry) => entry.primary && entry.verified) ??
    validEntries.find((entry) => entry.verified) ??
    validEntries.find((entry) => entry.primary) ??
    validEntries[0]

  return selected?.email ?? null
}

/**
 * 带超时与瞬态重试保护地拉取 GitHub 私有主邮箱。
 */
export async function fetchGithubPrimaryEmail(
  accessToken: string,
  options?: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
  },
): Promise<string | null> {
  if (!accessToken?.trim()) {
    return null
  }

  const fetchImpl = options?.fetchImpl ?? fetch
  const timeoutMs = options?.timeoutMs ?? GITHUB_OAUTH_TIMEOUT_MS

  return withTransientRetry(
    async () => {
      const res = await fetchImpl('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'collab-ai-studio',
        },
        signal: AbortSignal.timeout(timeoutMs),
      })

      if (TRANSIENT_HTTP_STATUSES.has(res.status)) {
        const error = new Error(`GitHub user emails request failed with HTTP ${res.status}`) as Error & {
          transient: boolean
          status: number
        }
        error.transient = true
        error.status = res.status
        throw error
      }

      if (!res.ok) {
        return null
      }

      const data: unknown = await res.json()
      return pickPrimaryGithubEmail(data)
    },
    {
      maxAttempts: options?.maxAttempts,
      baseDelayMs: options?.baseDelayMs,
    },
  )
}
