import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTH_ERROR_QUERY_KEYS,
  deriveUserSyncAction,
  mapAuthErrorMessage,
  resolveAuthCallbackUrl,
} from '../../src/utils/auth/authFlow.ts'

test('resolveAuthCallbackUrl preserves workspace routes, strips error query params, and rejects unsafe or root paths', () => {
  assert.deepEqual(AUTH_ERROR_QUERY_KEYS, ['error'])

  assert.equal(resolveAuthCallbackUrl('/workspace/rm_8f3k2a'), '/workspace/rm_8f3k2a')
  assert.equal(
    resolveAuthCallbackUrl('/workspace/all', '?q=doc&error=OAuthCallback'),
    '/workspace/all?q=doc',
  )
  assert.equal(
    resolveAuthCallbackUrl('/workspace/all', 'error=AccessDenied'),
    '/workspace/all',
  )

  assert.equal(resolveAuthCallbackUrl('/'), '/workspace')
  assert.equal(resolveAuthCallbackUrl(''), '/workspace')
  assert.equal(resolveAuthCallbackUrl(null), '/workspace')
  assert.equal(resolveAuthCallbackUrl(undefined), '/workspace')
  assert.equal(resolveAuthCallbackUrl('/api/auth/signin'), '/workspace')
  assert.equal(resolveAuthCallbackUrl('//evil.com'), '/workspace')
  assert.equal(resolveAuthCallbackUrl('https://evil.com'), '/workspace')
})

test('mapAuthErrorMessage maps NextAuth error codes to actionable Chinese messages and returns null for empty input', () => {
  assert.equal(mapAuthErrorMessage(null), null)
  assert.equal(mapAuthErrorMessage(undefined), null)
  assert.equal(mapAuthErrorMessage(''), null)
  assert.equal(mapAuthErrorMessage('   '), null)

  const oauthCallback = mapAuthErrorMessage('OAuthCallback')
  assert.equal(oauthCallback?.code, 'OAuthCallback')
  assert.equal(oauthCallback?.title, 'GitHub 授权连接超时或状态失效')
  assert.ok(oauthCallback?.description.includes('自动清理'))

  const oauthSignin = mapAuthErrorMessage('OAuthSignin')
  assert.equal(oauthSignin?.code, 'OAuthSignin')
  assert.equal(oauthSignin?.title, 'GitHub 授权连接超时或状态失效')

  const callbackErr = mapAuthErrorMessage('Callback')
  assert.equal(callbackErr?.code, 'Callback')
  assert.equal(callbackErr?.title, '账户存储服务暂未就绪')

  const createAccErr = mapAuthErrorMessage('OAuthCreateAccount')
  assert.equal(createAccErr?.code, 'OAuthCreateAccount')
  assert.equal(createAccErr?.title, '账户存储服务暂未就绪')

  const notLinked = mapAuthErrorMessage('OAuthAccountNotLinked')
  assert.equal(notLinked?.code, 'OAuthAccountNotLinked')
  assert.equal(notLinked?.title, '该邮箱已关联其他登录方式')

  const denied = mapAuthErrorMessage('AccessDenied')
  assert.equal(denied?.code, 'AccessDenied')
  assert.equal(denied?.title, '已取消 GitHub 授权')

  const configErr = mapAuthErrorMessage('Configuration')
  assert.equal(configErr?.code, 'Configuration')
  assert.equal(configErr?.title, '服务端登录配置异常')

  const unknown = mapAuthErrorMessage('SomeUnexpectedCode')
  assert.equal(unknown?.code, 'SomeUnexpectedCode')
  assert.equal(unknown?.title, '登录未能完成')
})

test('deriveUserSyncAction keeps loading silent, normalizes authenticated user fields, and resets unauthenticated state', () => {
  assert.deepEqual(deriveUserSyncAction('loading', null), { type: 'noop' })
  assert.deepEqual(
    deriveUserSyncAction('loading', { id: 'u_1', name: 'Alice' }),
    { type: 'noop' },
  )

  assert.deepEqual(
    deriveUserSyncAction('authenticated', {
      id: 'u_123',
      name: 'Alice',
      email: null,
      image: undefined,
    }),
    {
      type: 'set',
      user: {
        id: 'u_123',
        name: 'Alice',
        email: '',
        image: '',
      },
    },
  )

  assert.deepEqual(deriveUserSyncAction('authenticated', null), {
    type: 'reset',
  })
  assert.deepEqual(deriveUserSyncAction('authenticated', {}), {
    type: 'reset',
  })
  assert.deepEqual(
    deriveUserSyncAction('unauthenticated', { id: 'u_1', name: 'Alice' }),
    { type: 'reset' },
  )
})
