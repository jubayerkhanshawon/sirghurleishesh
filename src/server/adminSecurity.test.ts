import assert from 'node:assert/strict';
import test from 'node:test';
import {adminCookie, createAdminSession, readAdminCookie, validAdminOrigin, verifyAdminSession} from './adminSecurity';

const secret = 'test-only-session-secret-with-more-than-32-characters';

test('admin session validates only its signed, unexpired token', () => {
  const now = Date.UTC(2026, 0, 1);
  const token = createAdminSession(secret, now);
  assert.equal(verifyAdminSession(token, secret, now), true);
  assert.equal(verifyAdminSession(token, 'a-different-secret-that-is-long-enough', now), false);
  assert.equal(verifyAdminSession(`${token}x`, secret, now), false);
  assert.equal(verifyAdminSession(token, secret, now + 8 * 60 * 60 * 1000 + 1000), false);
});

test('admin cookie is host-only, secure, HttpOnly, and strict same-site', () => {
  const cookie = adminCookie('signed-token');
  assert.match(cookie, /^__Host-sgs_admin=signed-token;/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal(readAdminCookie(`other=x; ${cookie.split(';')[0]}`), 'signed-token');
});

test('admin mutations accept only same-host HTTPS origins', () => {
  assert.equal(validAdminOrigin('https://sirghurleishesh.vercel.app', 'sirghurleishesh.vercel.app'), true);
  assert.equal(validAdminOrigin('http://sirghurleishesh.vercel.app', 'sirghurleishesh.vercel.app'), false);
  assert.equal(validAdminOrigin('https://attacker.example', 'sirghurleishesh.vercel.app'), false);
  assert.equal(validAdminOrigin(undefined, 'sirghurleishesh.vercel.app'), false);
});
