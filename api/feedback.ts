type FeedbackRequest = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};

type FeedbackResponse = {
  status: (code: number) => FeedbackResponse;
  json: (value: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

type FeedbackEnv = { SUPABASE_URL?: string; SUPABASE_SERVICE_ROLE_KEY?: string };
const env = (globalThis as typeof globalThis & { process?: { env?: FeedbackEnv } }).process?.env;

export default async function handler(req: FeedbackRequest, res: FeedbackResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  const host = typeof req.headers?.host === 'string' ? req.headers.host : '';
  try {
    const originUrl = new URL(origin);
    if (originUrl.protocol !== 'https:' || originUrl.host !== host) {
      return res.status(403).json({ error: 'Feedback must be sent from the game page.' });
    }
  } catch {
    return res.status(403).json({ error: 'Feedback must be sent from the game page.' });
  }

  const projectUrl = env?.SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!projectUrl || !key) return res.status(503).json({ error: 'Feedback service is not configured yet.' });
  try {
    if (new URL(projectUrl).protocol !== 'https:') {
      return res.status(503).json({ error: 'Feedback service is not configured yet.' });
    }
  } catch {
    return res.status(503).json({ error: 'Feedback service is not configured yet.' });
  }

  const body = req.body as Record<string, unknown> | null;
  const category = body?.category;
  const message = typeof body?.message === 'string'
    ? body.message.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()
    : '';
  if (!['bug', 'idea', 'other'].includes(String(category)) || message.length < 5 || message.length > 500) {
    return res.status(400).json({ error: 'Choose a feedback type and write 5–500 characters.' });
  }

  try {
    const endpoint = new URL('/rest/v1/player_feedback', projectUrl);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ category, message }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return res.status(502).json({ error: 'Feedback could not be saved right now.' });
    return res.status(201).json({ ok: true });
  } catch {
    return res.status(502).json({ error: 'Feedback could not be saved right now.' });
  }
}
