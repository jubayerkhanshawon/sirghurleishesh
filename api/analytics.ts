import {createHmac} from 'node:crypto';

const keyedHash = (value: string, secret: string) => createHmac('sha256', secret).update(value).digest('hex');
const validAdminOrigin = (origin: string | undefined, host: string | undefined) => {
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && parsed.host.toLowerCase() === host.toLowerCase();
  } catch { return false; }
};

type AnalyticsRequest = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> };
type AnalyticsResponse = { status: (code: number) => AnalyticsResponse; json: (value: unknown) => void; setHeader: (name: string, value: string) => void; end?: () => void };
type AnalyticsEnv = { SUPABASE_URL?: string; SUPABASE_SERVICE_ROLE_KEY?: string };
const env = (globalThis as typeof globalThis & {process?: {env?: AnalyticsEnv}}).process?.env;
const getHeader = (req: AnalyticsRequest, name: string): string | undefined => {
  const value = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

export default async function handler(req: AnalyticsRequest, res: AnalyticsResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') return res.status(405).json({error: 'Method not allowed.'});
  if (!validAdminOrigin(getHeader(req, 'origin'), getHeader(req, 'host'))) {
    return res.status(403).json({error: 'Request origin is not allowed.'});
  }
  const visitorId = (req.body as {visitorId?: unknown} | null)?.visitorId;
  if (typeof visitorId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
    return res.status(400).json({error: 'Invalid visitor identifier.'});
  }
  const rawUrl = env?.SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!rawUrl || !key) return res.status(204).end?.();
  try {
    const projectUrl = new URL(rawUrl);
    if (projectUrl.protocol !== 'https:') return res.status(204).end?.();
    const visitorHash = keyedHash(visitorId, key);
    const forwardedFor = getHeader(req, 'x-forwarded-for') ?? getHeader(req, 'x-real-ip') ?? '';
    const network = forwardedFor.split(',').at(-1)?.trim();
    // The raw IP is never transmitted to or stored in Supabase.
    const networkHash = keyedHash(network || 'unknown-network', key);
    const response = await fetch(new URL('/rest/v1/rpc/record_daily_player', projectUrl.origin), {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({p_visitor_hash: visitorHash, p_network_hash: networkHash}),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return res.status(204).end?.();
    return res.status(204).end?.();
  } catch {
    return res.status(204).end?.();
  }
}
