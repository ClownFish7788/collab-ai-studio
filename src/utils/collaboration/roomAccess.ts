import type { Role } from '@/app/store/useEditorStore'

export type RoomAccessFailureKind = 'not_found' | 'service_error' | 'claim_error'

export type RoomAccessScope = {
  roomId: string
  principal: string
  notFound: boolean
  failureKind?: RoomAccessFailureKind
}

export const matchesRoomAccess = (scope: RoomAccessScope | null, roomId: string, principal: string): boolean =>
    scope?.roomId === roomId && scope.principal === principal

export type RoomValidationResult = {
  success: boolean
  message?: {
    role?: Role
  }
}

export type RoomAccessOutcome =
  | { kind: 'ok'; role: Role }
  | { kind: 'claim_local' }
  | { kind: 'not_found'; showLoginAction: boolean }
  | { kind: 'service_error'; retryable: true; showLoginAction: false }

// undefined 表示校验失败且无法确认权限；null 表示服务端明确拒绝访问。
export const getConfirmedRoomRole = (status: number, result: RoomValidationResult): Role | undefined => {
  if (status === 401 || status === 403 || status === 404) return null
  const role = result?.message?.role
  if (status === 200 && result?.success && (role === 'owner' || role === 'collaborator' || role === 'viewer')) return role
  return undefined
}

export const resolveRoomAccessOutcome = (params: {
  authenticated: boolean
  localDoc: boolean
  hasLocalDoc?: boolean
  status?: number
  result?: RoomValidationResult | null
  networkError?: boolean
}): RoomAccessOutcome => {
  if (!params.authenticated) {
    if (params.localDoc) {
      return { kind: 'ok', role: null }
    }
    return { kind: 'not_found', showLoginAction: true }
  }

  if (params.networkError || typeof params.status !== 'number') {
    return { kind: 'service_error', retryable: true, showLoginAction: false }
  }

  if (params.status === 404 && params.hasLocalDoc === true) {
    return { kind: 'claim_local' }
  }

  const confirmed = getConfirmedRoomRole(
    params.status,
    params.result ?? { success: false },
  )
  if (confirmed === 'owner' || confirmed === 'collaborator' || confirmed === 'viewer') {
    return { kind: 'ok', role: confirmed }
  }
  if (confirmed === null) {
    return { kind: 'not_found', showLoginAction: false }
  }
  return { kind: 'service_error', retryable: true, showLoginAction: false }
}

export const resolveRoomAccess = (
  authenticated: boolean,
  localDoc: boolean,
  result?: RoomValidationResult
) => {
  if (!authenticated) {
    return { notFound: !localDoc }
  }

  if (!result?.success || !result.message?.role) {
    return { notFound: true }
  }

  return { notFound: false, role: result.message.role }
}
