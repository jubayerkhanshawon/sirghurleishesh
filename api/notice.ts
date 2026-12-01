import {fetchWithRetry} from './_shared/fetchWithRetry';

type NoticeRequest = { method?: string };
type NoticeResponse = {
  status: (code: number) => NoticeResponse;
  json: (value: unknown) => void;
  setHeader: (name: string, value: string) => void;
};
type NoticeEnv = { SUPABASE_URL?: string; SUPABASE_SERVICE_ROLE_KEY?: string };
const env = (globalThis as typeof globalThis & {process?: {env?: NoticeEnv}}).process?.env;

export default async function handler(req: NoticeRequest, res: NoticeResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Allow', 'GET');
  if (req.method !== 'GET') return res.status(405).json({error: 'Method not allowed.'});

  const rawUrl = env?.SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!rawUrl || !key) return res.status(200).json({notice: null});
  try {
    const projectUrl = new URL(rawUrl);
    if (projectUrl.protocol !== 'https:') return res.status(200).json({notice: null});
    const url = new URL('/rest/v1/game_notice', projectUrl.origin);
    url.searchParams.set('select', 'title,message,active,updated_at');
    url.searchParams.set('id', 'eq.1');
    url.searchParams.set('active', 'eq.true');
    url.searchParams.set('limit', '1');
    const response = await fetchWithRetry(url, {
      headers: {apikey: key, Authorization: `Bearer ${key}`},
    });
    if (!response.ok) return res.status(200).json({notice: null});
    const rows = await response.json() as unknown;
    const notice = Array.isArray(rows) ? rows[0] ?? null : null;
    return res.status(200).json({notice});
  } catch {
    return res.status(200).json({notice: null});
  }
}
