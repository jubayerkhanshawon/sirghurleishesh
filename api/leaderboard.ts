import {fetchWithRetry} from './_shared/fetchWithRetry';

type ApiRequest = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | undefined>;
};

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (value: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

type LeaderboardEnv = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

const env = (globalThis as typeof globalThis & { process?: { env?: LeaderboardEnv } })
  .process?.env;

const getConfig = () => {
  const rawUrl = env?.SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!rawUrl || !key) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return null;
    return { url: url.origin, key };
  } catch {
    return null;
  }
};

function respondUnavailable(res: ApiResponse) {
  res.status(503).json({
    error: 'Leaderboard is not configured yet. Try again later.',
    code: 'LEADERBOARD_NOT_CONFIGURED',
  });
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Allow', 'GET, POST');

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const config = getConfig();
  if (!config) return respondUnavailable(res);

  const headers = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    'Content-Type': 'application/json',
  };

  try {
    if (req.method === 'GET') {
      const url = new URL('/rest/v1/leaderboard_entries', config.url);
      url.searchParams.set('select', 'id,display_name,score,subjects,created_at');
      url.searchParams.set('order', 'score.desc,created_at.asc');
      url.searchParams.set('limit', '50');
      const upstream = await fetchWithRetry(url, {headers});
      if (!upstream.ok) throw new Error('Leaderboard read failed.');
      const entries = (await upstream.json()) as unknown;
      return res.status(200).json({ entries });
    }

    const body = req.body as Record<string, unknown> | null;
    const displayName = typeof body?.displayName === 'string'
      ? body.displayName.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 16)
      : '';
    const score = body?.score;
    const subjects = body?.subjects;
    if (
      !displayName ||
      !Number.isInteger(score) ||
      (score as number) < 0 ||
      (score as number) > 200_000 ||
      !Number.isInteger(subjects) ||
      (subjects as number) < 1 ||
      (subjects as number) > 6
    ) {
      return res.status(400).json({ error: 'Enter a nickname and a valid score from a run that reached at least one subject.' });
    }

    const url = new URL('/rest/v1/rpc/submit_leaderboard_score', config.url);
    let upstream = await fetchWithRetry(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_display_name: displayName, p_score: score, p_subjects: subjects }),
    }, {idempotent: true});
    if (upstream.status === 404 && subjects === 6) {
      // Keep full clears working until the one-time SQL migration adds p_subjects.
      upstream = await fetchWithRetry(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_display_name: displayName, p_score: score }),
      }, {idempotent: true});
    } else if (upstream.status === 404) {
      return res.status(503).json({ error: 'Partial-run scores need the leaderboard database update. Run supabase/leaderboard.sql once, then try again.' });
    }
    if (!upstream.ok) throw new Error('Leaderboard submission failed.');
    const result = (await upstream.json()) as unknown;
    return res.status(200).json({ entry: Array.isArray(result) ? result[0] : result });
  } catch {
    return res.status(502).json({ error: 'Leaderboard is temporarily unavailable. Please try again.' });
  }
}
