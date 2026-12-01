import {createHmac, timingSafeEqual} from 'node:crypto';

const COOKIE_NAME = '__Host-sgs_admin';
const SESSION_SECONDS = 8 * 60 * 60;

function encode(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function signature(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createAdminSession(secret: string, now = Date.now()): string {
  const payload = encode(JSON.stringify({exp: Math.floor(now / 1000) + SESSION_SECONDS}));
  return `${payload}.${signature(payload, secret)}`;
}

export function verifyAdminSession(token: string | undefined, secret: string, now = Date.now()): boolean {
  if (!token || !secret || secret.length < 32) return false;
  const [payload, suppliedSignature, extra] = token.split('.');
  if (!payload || !suppliedSignature || extra !== undefined) return false;
  const expectedSignature = signature(payload, secret);
  const supplied = Buffer.from(suppliedSignature, 'base64url');
  const expected = Buffer.from(expectedSignature, 'base64url');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {exp?: unknown};
    return typeof parsed.exp === 'number' && Number.isSafeInteger(parsed.exp) && parsed.exp > Math.floor(now / 1000);
  } catch {
    return false;
  }
}

export function readAdminCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const prefix = `${COOKIE_NAME}=`;
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie?.slice(prefix.length);
}

export function adminCookie(token: string, maxAge = SESSION_SECONDS): string {
  return `${COOKIE_NAME}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

export function validAdminOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

export function keyedHash(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function constantTimeSecretMatch(value: string, expectedValue: string, secret: string): boolean {
  const actual = createHmac('sha256', secret).update(value).digest();
  const expected = createHmac('sha256', secret).update(expectedValue).digest();
  return timingSafeEqual(actual, expected);
}
