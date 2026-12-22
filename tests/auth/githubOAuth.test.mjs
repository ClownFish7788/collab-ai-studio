import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GITHUB_OAUTH_TIMEOUT_MS,
  createGithubHttpAgent,
  fetchGithubPrimaryEmail,
  isTransientOAuthNetworkError,
  pickPrimaryGithubEmail,
  withTransientRetry,
} from '../../src/lib/githubOAuth.ts'

test('createGithubHttpAgent disables HTTP keepAlive to avoid half-closed proxy sockets', () => {
  const agent = createGithubHttpAgent()
  try {
    assert.equal(agent.keepAlive, false)
  } finally {
    agent.destroy()
  }
})

test('isTransientOAuthNetworkError detects transient network errors and excludes OAuth protocol errors', () => {
  assert.equal(
    isTransientOAuthNetworkError(Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })),
    true,
  )
  assert.equal(
    isTransientOAuthNetworkError(Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' })),
    true,
  )

  const rpError = new Error('outgoing request timed out after 15000ms')
  rpError.name = 'RPError'
  assert.equal(isTransientOAuthNetworkError(rpError), true)

  const fetchError = new TypeError('fetch failed', {
    cause: { code: 'UND_ERR_CONNECT_TIMEOUT' },
  })
  assert.equal(isTransientOAuthNetworkError(fetchError), true)

  assert.equal(
    isTransientOAuthNetworkError(new Error('OPError: bad_verification_code')),
    false,
  )
  assert.equal(
    isTransientOAuthNetworkError(new Error('checks.state argument is missing: state mismatch')),
    false,
  )
  assert.equal(
    isTransientOAuthNetworkError({ error: 'incorrect_client_credentials', message: 'client auth failed' }),
    false,
  )
  assert.equal(
    isTransientOAuthNetworkError(
      new TypeError('fetch failed', { cause: new Error('bad_verification_code') }),
    ),
    false,
  )
})

test('withTransientRetry retries transient errors with linear backoff and skips non-transient errors', async () => {
  const delays = []
  let attempts = 0

  const recovered = await withTransientRetry(
    async () => {
      attempts += 1
      if (attempts === 1) {
        throw Object.assign(new Error('socket reset'), { code: 'ECONNRESET' })
      }
      return 'ok'
    },
    {
      maxAttempts: 3,
      baseDelayMs: 1,
      sleepImpl: async (ms) => {
        delays.push(ms)
      },
    },
  )

  assert.equal(recovered, 'ok')
  assert.equal(attempts, 2)
  assert.deepEqual(delays, [1])

  let exhaustedAttempts = 0
  const exhaustedDelays = []
  await assert.rejects(
    () =>
      withTransientRetry(
        async () => {
          exhaustedAttempts += 1
          throw Object.assign(new Error('request timed out'), { code: 'ETIMEDOUT' })
        },
        {
          maxAttempts: 3,
          baseDelayMs: 1,
          sleepImpl: async (ms) => {
            exhaustedDelays.push(ms)
          },
        },
      ),
    /request timed out/,
  )
  assert.equal(exhaustedAttempts, 3)
  assert.deepEqual(exhaustedDelays, [1, 2])

  let oauthAttempts = 0
  await assert.rejects(
    () =>
      withTransientRetry(
        async () => {
          oauthAttempts += 1
          throw Object.assign(new Error('bad_verification_code'), { error: 'bad_verification_code' })
        },
        {
          maxAttempts: 3,
          baseDelayMs: 1,
        },
      ),
    /bad_verification_code/,
  )
  assert.equal(oauthAttempts, 1)
})

test('pickPrimaryGithubEmail applies strict priority and safely handles empty or invalid payloads', () => {
  assert.equal(
    pickPrimaryGithubEmail([
      { email: 'unverified-primary@example.com', primary: true, verified: false },
      { email: 'verified-primary@example.com', primary: true, verified: true },
      { email: 'secondary-verified@example.com', primary: false, verified: true },
    ]),
    'verified-primary@example.com',
  )

  assert.equal(
    pickPrimaryGithubEmail([
      { email: 'unverified-primary@example.com', primary: true, verified: false },
      { email: 'verified-only@example.com', primary: false, verified: true },
    ]),
    'verified-only@example.com',
  )

  assert.equal(
    pickPrimaryGithubEmail([
      { email: 'plain@example.com', primary: false, verified: false },
      { email: 'primary-unverified@example.com', primary: true, verified: false },
    ]),
    'primary-unverified@example.com',
  )

  assert.equal(
    pickPrimaryGithubEmail([{ email: '  fallback@example.com  ', primary: false, verified: false }]),
    'fallback@example.com',
  )

  assert.equal(pickPrimaryGithubEmail([]), null)
  assert.equal(pickPrimaryGithubEmail(null), null)
  assert.equal(pickPrimaryGithubEmail([{ email: '   ' }, {}]), null)
})

test('fetchGithubPrimaryEmail sends required headers, retries 503, and returns null on 403 or empty list', async () => {
  const calls = []
  let callCount = 0

  const email = await fetchGithubPrimaryEmail('gho_test_token', {
    baseDelayMs: 1,
    fetchImpl: async (url, init) => {
      calls.push({ url, init })
      callCount += 1
      if (callCount === 1) {
        return new Response('Service Unavailable', { status: 503 })
      }
      return new Response(
        JSON.stringify([
          { email: 'private@example.com', primary: true, verified: true },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    },
  })

  assert.equal(email, 'private@example.com')
  assert.equal(callCount, 2)
  assert.equal(calls[0].url, 'https://api.github.com/user/emails')
  assert.deepEqual(calls[0].init.headers, {
    Authorization: 'Bearer gho_test_token',
    Accept: 'application/vnd.github+json',
    'User-Agent': 'collab-ai-studio',
  })
  assert.ok(calls[0].init.signal instanceof AbortSignal)
  assert.equal(GITHUB_OAUTH_TIMEOUT_MS, 15_000)

  const forbiddenEmail = await fetchGithubPrimaryEmail('gho_test_token', {
    baseDelayMs: 1,
    fetchImpl: async () => new Response('Forbidden', { status: 403 }),
  })
  assert.equal(forbiddenEmail, null)

  const emptyEmail = await fetchGithubPrimaryEmail('gho_test_token', {
    baseDelayMs: 1,
    fetchImpl: async () =>
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  })
  assert.equal(emptyEmail, null)

  const blankTokenEmail = await fetchGithubPrimaryEmail('   ', {
    fetchImpl: async () => {
      throw new Error('should not be called')
    },
  })
  assert.equal(blankTokenEmail, null)
})
