import {createHmac, timingSafeEqual} from 'node:crypto';
import {fetchWithRetry} from '../server/fetchWithRetry';

const COOKIE_NAME = '__Host-sgs_admin';
const SESSION_SECONDS = 8 * 60 * 60;
function encode(value: string): string { return Buffer.from(value, 'utf8').toString('base64url'); }
function signature(payload: string, secret: string): string { return createHmac('sha256', secret).update(payload).digest('base64url'); }
function createAdminSession(secret: string, now = Date.now()): string {
  const payload = encode(JSON.stringify({exp: Math.floor(now / 1000) + SESSION_SECONDS}));
  return `${payload}.${signature(payload, secret)}`;
}
function verifyAdminSession(token: string | undefined, secret: string, now = Date.now()): boolean {
  if (!token || !secret || secret.length < 32) return false;
  const [payload, suppliedSignature, extra] = token.split('.');
  if (!payload || !suppliedSignature || extra !== undefined) return false;
  const expected = Buffer.from(signature(payload, secret), 'base64url');
  const supplied = Buffer.from(suppliedSignature, 'base64url');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {exp?: unknown};
    return typeof parsed.exp === 'number' && Number.isSafeInteger(parsed.exp) && parsed.exp > Math.floor(now / 1000);
  } catch { return false; }
}
function readAdminCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const prefix = `${COOKIE_NAME}=`;
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie?.slice(prefix.length);
}
function adminCookie(token: string, maxAge = SESSION_SECONDS): string {
  return `${COOKIE_NAME}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}
function validAdminOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
}
function keyedHash(value: string, secret: string): string { return createHmac('sha256', secret).update(value).digest('hex'); }
function constantTimeSecretMatch(value: string, expectedValue: string, secret: string): boolean {
  const actual = createHmac('sha256', secret).update(value).digest();
  const expected = createHmac('sha256', secret).update(expectedValue).digest();
  return timingSafeEqual(actual, expected);
}

type AdminRequest = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};
type AdminResponse = {
  status: (code: number) => AdminResponse;
  json: (value: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  end?: () => void;
};
type AdminEnv = {
  ADMIN_PASSWORD?: string;
  ADMIN_SESSION_SECRET?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

const env = (globalThis as typeof globalThis & {process?: {env?: AdminEnv}}).process?.env;
const header = (req: AdminRequest, name: string): string | undefined => {
  const value = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};
const bodyRecord = (body: unknown): Record<string, unknown> | null =>
  body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null;

function getConfig() {
  const password = env?.ADMIN_PASSWORD;
  const secret = env?.ADMIN_SESSION_SECRET;
  const rawUrl = env?.SUPABASE_URL;
  const serviceKey = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!password || password.length < 16 || !secret || secret.length < 32 || !rawUrl || !serviceKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    return {password, secret, supabaseUrl: parsed.origin, serviceKey};
  } catch {
    return null;
  }
}

function sendError(res: AdminResponse, code: number, error: string) {
  return res.status(code).json({error});
}

async function supabaseRequest(config: NonNullable<ReturnType<typeof getConfig>>, path: string, init?: RequestInit) {
  const method = (init?.method ?? 'GET').toUpperCase();
  return fetchWithRetry(new URL(path, config.supabaseUrl), {
    ...init,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  }, {idempotent: method === 'POST' && path.startsWith('/rest/v1/game_notice')});
}

export default async function handler(req: AdminRequest, res: AdminResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Vary', 'Cookie, Origin');
  res.setHeader('Allow', 'GET, POST, PATCH');
  if (!['GET', 'POST', 'PATCH'].includes(req.method ?? '')) return sendError(res, 405, 'Method not allowed.');

  if (req.method !== 'GET' && !validAdminOrigin(header(req, 'origin'), header(req, 'host'))) {
    return sendError(res, 403, 'Request origin is not allowed.');
  }
  const config = getConfig();
  if (!config) return sendError(res, 503, 'Admin is not configured. Add the required server-only environment variables.');

  if (req.method === 'POST') {
    const action = bodyRecord(req.body)?.action;
    if (action === 'logout') {
      res.setHeader('Set-Cookie', adminCookie('', 0));
      res.status(200).json({ok: true});
      return;
    }
    if (action !== 'login') return sendError(res, 400, 'Unknown admin action.');
    const ipHeader = header(req, 'x-forwarded-for') ?? header(req, 'x-real-ip') ?? '';
    const ip = ipHeader.split(',').at(-1)?.trim() ?? '';
    const ipHash = keyedHash(ip || 'unknown-network', config.secret);
    try {
      const attempt = await supabaseRequest(config, '/rest/v1/rpc/consume_admin_login_attempt', {
        method: 'POST',
        body: JSON.stringify({p_network_hash: ipHash}),
      });
      if (!attempt.ok) return sendError(res, 503, 'Admin login is temporarily unavailable.');
      if ((await attempt.json()) !== true) return sendError(res, 429, 'Too many login attempts. Try again later.');
    } catch {
      return sendError(res, 503, 'Admin login is temporarily unavailable.');
    }

    const password = bodyRecord(req.body)?.password;
    if (typeof password !== 'string' || password.length > 256 || !constantTimeSecretMatch(password, config.password, config.secret)) {
      return sendError(res, 401, 'Incorrect password.');
    }
    const token = createAdminSession(config.secret);
    res.setHeader('Set-Cookie', adminCookie(token));
    res.status(200).json({ok: true});
    return;
  }

  const token = readAdminCookie(header(req, 'cookie'));
  if (!verifyAdminSession(token, config.secret)) return sendError(res, 401, 'Admin login required.');

  if (req.method === 'PATCH') {
    const body = bodyRecord(req.body);
    const title = typeof body?.title === 'string' ? body.title.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
    const message = typeof body?.message === 'string' ? body.message.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '';
    const active = body?.active;
    if (title.length > 90 || message.length > 500 || typeof active !== 'boolean' || (active && (!title || !message))) {
      return sendError(res, 400, 'Use a title up to 90 characters and a message up to 500 characters.');
    }
    try {
      const response = await supabaseRequest(config, '/rest/v1/game_notice?on_conflict=id', {
        method: 'POST',
        headers: {Prefer: 'resolution=merge-duplicates,return=representation'},
        body: JSON.stringify({id: 1, title, message, active, updated_at: new Date().toISOString()}),
      });
      if (!response.ok) return sendError(res, 502, 'Notice could not be saved.');
      const rows = await response.json() as unknown;
      res.status(200).json({notice: Array.isArray(rows) ? rows[0] : rows});
      return;
    } catch {
      return sendError(res, 502, 'Notice could not be saved.');
    }
  }

  try {
    const [summaryRes, leaderboardRes, feedbackRes, noticeRes] = await Promise.all([
      supabaseRequest(config, '/rest/v1/rpc/admin_dashboard_summary', {method: 'POST', body: '{}'}),
      supabaseRequest(config, '/rest/v1/leaderboard_entries?select=display_name,score,subjects,created_at&order=created_at.desc&limit=20'),
      supabaseRequest(config, '/rest/v1/player_feedback?select=id,category,message,created_at&order=created_at.desc&limit=20'),
      supabaseRequest(config, '/rest/v1/game_notice?select=id,title,message,active,updated_at&id=eq.1&limit=1'),
    ]);
    if (!summaryRes.ok || !leaderboardRes.ok || !feedbackRes.ok || !noticeRes.ok) {
      return sendError(res, 502, 'Dashboard data is unavailable. Check the Supabase migration.');
    }
    const [summary, leaderboard, feedback, notices] = await Promise.all([
      summaryRes.json(), leaderboardRes.json(), feedbackRes.json(), noticeRes.json(),
    ]);
    res.status(200).json({
      summary,
      leaderboard: Array.isArray(leaderboard) ? leaderboard : [],
      feedback: Array.isArray(feedback) ? feedback : [],
      notice: Array.isArray(notices) ? notices[0] ?? null : null,
    });
  } catch {
    return sendError(res, 502, 'Dashboard data is temporarily unavailable.');
  }
}
