import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getConfirmedRoomRole,
  matchesRoomAccess,
  resolveRoomAccessOutcome,
} from '../../src/utils/collaboration/roomAccess.ts'

test('matchesRoomAccess matches identical roomId and principal and rejects mismatches', () => {
  assert.equal(matchesRoomAccess(null, 'room-1', 'user-1'), false)
  assert.equal(
    matchesRoomAccess(
      { roomId: 'room-1', principal: 'user-1', notFound: false },
      'room-1',
      'user-1',
    ),
    true,
  )
  assert.equal(
    matchesRoomAccess(
      { roomId: 'room-1', principal: 'user-1', notFound: true, failureKind: 'service_error' },
      'room-1',
      'user-2',
    ),
    false,
  )
  assert.equal(
    matchesRoomAccess(
      { roomId: 'room-1', principal: 'local', notFound: true, failureKind: 'not_found' },
      'room-2',
      'local',
    ),
    false,
  )
})

test('getConfirmedRoomRole distinguishes valid roles, explicit denials, and transient failures', () => {
  for (const role of ['owner', 'collaborator', 'viewer']) {
    assert.equal(
      getConfirmedRoomRole(200, { success: true, message: { role } }),
      role,
    )
  }

  for (const status of [401, 403, 404]) {
    assert.equal(getConfirmedRoomRole(status, { success: false }), null)
  }

  for (const status of [500, 502, 503]) {
    assert.equal(getConfirmedRoomRole(status, { success: false }), undefined)
  }

  assert.equal(getConfirmedRoomRole(200, { success: true, message: {} }), undefined)
  assert.equal(
    getConfirmedRoomRole(200, { success: false, message: { role: 'owner' } }),
    undefined,
  )
})

test('resolveRoomAccessOutcome handles unauthenticated local and missing documents', () => {
  assert.deepEqual(
    resolveRoomAccessOutcome({ authenticated: false, localDoc: true }),
    { kind: 'ok', role: null },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({ authenticated: false, localDoc: false }),
    { kind: 'not_found', showLoginAction: true },
  )
})

test('resolveRoomAccessOutcome grants access for confirmed cloud roles without login prompt', () => {
  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      status: 200,
      result: { success: true, message: { role: 'owner' } },
    }),
    { kind: 'ok', role: 'owner' },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      status: 200,
      result: { success: true, message: { role: 'collaborator' } },
    }),
    { kind: 'ok', role: 'collaborator' },
  )
})

test('resolveRoomAccessOutcome maps 401/403/404 to not_found with showLoginAction=false', () => {
  for (const status of [401, 403, 404]) {
    assert.deepEqual(
      resolveRoomAccessOutcome({
        authenticated: true,
        localDoc: false,
        status,
        result: { success: false },
      }),
      { kind: 'not_found', showLoginAction: false },
    )
  }
})

test('resolveRoomAccessOutcome separates 5xx/malformed/network failures as retryable service_error', () => {
  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      status: 500,
      result: {
        success: false,
        error: { name: 'PrismaClientInitializationError' },
      },
    }),
    { kind: 'service_error', retryable: true, showLoginAction: false },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      status: 503,
      result: null,
    }),
    { kind: 'service_error', retryable: true, showLoginAction: false },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      status: 200,
      result: { success: true, message: {} },
    }),
    { kind: 'service_error', retryable: true, showLoginAction: false },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      networkError: true,
    }),
    { kind: 'service_error', retryable: true, showLoginAction: false },
  )
})

test('resolveRoomAccessOutcome triggers claim_local only for authenticated 404 with hasLocalDoc=true', () => {
  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      hasLocalDoc: true,
      status: 404,
      result: { success: false },
    }),
    { kind: 'claim_local' },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      hasLocalDoc: false,
      status: 404,
      result: { success: false },
    }),
    { kind: 'not_found', showLoginAction: false },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      hasLocalDoc: true,
      status: 403,
      result: { success: false },
    }),
    { kind: 'not_found', showLoginAction: false },
  )

  assert.deepEqual(
    resolveRoomAccessOutcome({
      authenticated: true,
      localDoc: false,
      hasLocalDoc: true,
      status: 500,
      result: { success: false },
    }),
    { kind: 'service_error', retryable: true, showLoginAction: false },
  )
})
