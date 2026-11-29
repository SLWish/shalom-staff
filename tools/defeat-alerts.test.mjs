import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createAccessSignature,
  getInactiveMinutes,
  isDefeated,
  isValidAccessSignature,
  isValidEmail,
  nicknameKey,
  normalizeEmail,
} from '../netlify/functions/_shared/defeatAlerts.js'
import { normalizePushSubscription } from '../netlify/functions/_shared/defeatPush.js'
import { confirmsStoppedRecord, hasUnnotifiedStop, isOlderRecord } from '../netlify/functions/_shared/defeatConfirmation.js'

test('notifies a new confirmed stop once and retries deferred checks without repeating for timestamp changes', () => {
  const notified = { is_defeated: true, defeated_at: '2026-11-29T06:00:00Z', last_notified_at: '2026-11-29T06:01:00Z', notified_for_api_date: '2026-11-29T05:54:00Z' }
  assert.equal(hasUnnotifiedStop(notified), false)
  assert.equal(hasUnnotifiedStop({ ...notified, last_api_date: '2026-11-29T06:05:00Z' }), false)
  assert.equal(hasUnnotifiedStop({ ...notified, is_defeated: false }), true)
  assert.equal(hasUnnotifiedStop({ ...notified, defeated_at: '2026-11-29T07:00:00Z' }), true)
  assert.equal(hasUnnotifiedStop({ ...notified, last_notified_at: null }), true)
})

test('rechecks stale records and suppresses alerts when progress or API lag is observed', () => {
  const now = Date.parse('2026-11-29T07:11:00Z')
  const previous = { last_checked_at: '2026-11-29T07:10:00Z', last_api_date: '2026-11-29T07:05:00Z', last_wave: 100 }
  const current = { api_date: previous.last_api_date, wave: 100 }
  const verified = { apiDate: previous.last_api_date, wave: 100 }
  assert.equal(confirmsStoppedRecord(previous, current, verified, now), true)
  assert.equal(confirmsStoppedRecord(previous, current, { apiDate: '2026-11-29T07:10:50Z', wave: 101 }, now), false)
  assert.equal(confirmsStoppedRecord(previous, { api_date: '2026-11-29T07:06:00Z', wave: 101 }, { apiDate: '2026-11-29T07:06:00Z', wave: 101 }, now), false)
  assert.equal(confirmsStoppedRecord({}, current, verified, now), false)
  assert.equal(confirmsStoppedRecord({ ...previous, last_checked_at: '2026-11-29T06:00:00Z' }, current, verified, now), false)
  assert.equal(confirmsStoppedRecord(previous, current, { apiDate: null, wave: null }, now), false)
})

test('rejects game API responses that move recorded progress backwards', () => {
  const previous = { last_api_date: '2026-11-29T07:10:00Z', last_wave: 101 }
  assert.equal(isOlderRecord(previous, { api_date: '2026-11-29T07:05:00Z', wave: 100 }), true)
  assert.equal(isOlderRecord(previous, { api_date: previous.last_api_date, wave: 101 }), false)
})

test('normalizes subscriber identifiers', () => {
  assert.equal(normalizeEmail('  USER@Gmail.com '), 'user@gmail.com')
  assert.equal(nicknameKey('  SL_Wish '), 'sl_wish')
})

test('validates email addresses conservatively', () => {
  assert.equal(isValidEmail('member@gmail.com'), true)
  assert.equal(isValidEmail('not-an-email'), false)
})

test('marks a player defeated after five stopped minutes', () => {
  const now = Date.parse('2026-08-12T00:10:00.000Z')
  assert.equal(getInactiveMinutes('2026-08-12T00:05:01.000Z', now), 4)
  assert.equal(isDefeated('2026-08-12T00:05:01.000Z', now), false)
  assert.equal(getInactiveMinutes('2026-08-12T00:05:00.000Z', now), 5)
  assert.equal(isDefeated('2026-08-12T00:05:00.000Z', now), true)
})

test('signs email management access without exposing the manage token', () => {
  process.env.DEFEAT_LINK_SECRET = 'test-only-secret'
  const expiresAt = Date.now() + 60000
  const signature = createAccessSignature('subscriber-id', expiresAt)
  assert.equal(isValidAccessSignature('subscriber-id', expiresAt, signature), true)
  assert.equal(isValidAccessSignature('another-id', expiresAt, signature), false)
  assert.equal(isValidAccessSignature('subscriber-id', Date.now() - 1, signature), false)
})

test('accepts only complete HTTPS browser push subscriptions', () => {
  assert.deepEqual(normalizePushSubscription({
    endpoint: 'https://push.example.test/subscription-id',
    expirationTime: null,
    keys: { auth: 'auth-key', p256dh: 'public-key' },
  }), {
    auth: 'auth-key',
    endpoint: 'https://push.example.test/subscription-id',
    expirationTime: null,
    p256dh: 'public-key',
  })
  assert.equal(normalizePushSubscription({ endpoint: 'http://unsafe.example.test' }), null)
  assert.equal(normalizePushSubscription({ endpoint: 'https://push.example.test', keys: {} }), null)
})
