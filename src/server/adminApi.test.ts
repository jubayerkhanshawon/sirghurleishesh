import assert from 'node:assert/strict';
import test from 'node:test';

process.env.ADMIN_PASSWORD = 'A-very-long-test-admin-password';
process.env.ADMIN_SESSION_SECRET = 'test-session-secret-more-than-32-characters-long';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-role-key';
const {default: handler} = await import('../../api/admin');

class MockResponse {
  code = 200;
  headers: Record<string, string | string[]> = {};
  body: unknown;
  status(code: number) { this.code = code; return this; }
  setHeader(name: string, value: string | string[]) { this.headers[name] = value; }
  json(value: unknown) { this.body = value; }
}

const baseHeaders = {origin: 'https://sirghurleishesh.vercel.app', host: 'sirghurleishesh.vercel.app', 'x-forwarded-for': '203.0.113.10'};
const originalFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = originalFetch; });

test('admin rejects a cross-origin password attempt before touching Supabase', async () => {
  let requests = 0;
  globalThis.fetch = async () => { requests++; return new Response('true'); };
  const res = new MockResponse();
  await handler({method: 'POST', headers: {...baseHeaders, origin: 'https://evil.example'}, body: {action: 'login', password: process.env.ADMIN_PASSWORD}} as never, res as never);
  assert.equal(res.code, 403);
  assert.equal(requests, 0);
});

test('admin login sets an HttpOnly secure session and only successful credentials pass', async () => {
  globalThis.fetch = async () => new Response('true', {status: 200});
  const rejected = new MockResponse();
  await handler({method: 'POST', headers: baseHeaders, body: {action: 'login', password: 'wrong-password'}} as never, rejected as never);
  assert.equal(rejected.code, 401);
  const accepted = new MockResponse();
  await handler({method: 'POST', headers: baseHeaders, body: {action: 'login', password: process.env.ADMIN_PASSWORD}} as never, accepted as never);
  assert.equal(accepted.code, 200);
  assert.match(String(accepted.headers['Set-Cookie']), /HttpOnly; Secure; SameSite=Strict/);
});

test('admin dashboard requires a signed session and serves only requested summary rows', async () => {
  let requests = 0;
  globalThis.fetch = async (input) => {
    requests++;
    const path = new URL(String(input)).pathname;
    if (path.endsWith('/admin_dashboard_summary')) return Response.json({dailyPlayers: [], leaderboardEntries: 2, feedbackMessages: 1});
    if (path.endsWith('/leaderboard_entries')) return Response.json([]);
    if (path.endsWith('/player_feedback')) return Response.json([]);
    if (path.endsWith('/game_notice')) return Response.json([]);
    return new Response('not found', {status: 404});
  };
  const anonymous = new MockResponse();
  await handler({method: 'GET', headers: baseHeaders} as never, anonymous as never);
  assert.equal(anonymous.code, 401);
  assert.equal(requests, 0);

  const login = new MockResponse();
  globalThis.fetch = async () => new Response('true', {status: 200});
  await handler({method: 'POST', headers: baseHeaders, body: {action: 'login', password: process.env.ADMIN_PASSWORD}} as never, login as never);
  const cookie = String(login.headers['Set-Cookie']).split(';')[0];
  globalThis.fetch = async (input) => {
    requests++;
    const path = new URL(String(input)).pathname;
    if (path.endsWith('/admin_dashboard_summary')) return Response.json({dailyPlayers: [], leaderboardEntries: 2, feedbackMessages: 1});
    if (path.endsWith('/leaderboard_entries')) return Response.json([]);
    if (path.endsWith('/player_feedback')) return Response.json([]);
    if (path.endsWith('/game_notice')) return Response.json([]);
    return new Response('not found', {status: 404});
  };
  const dashboard = new MockResponse();
  await handler({method: 'GET', headers: {...baseHeaders, cookie}} as never, dashboard as never);
  assert.equal(dashboard.code, 200);
  assert.equal(requests, 4);
  assert.deepEqual((dashboard.body as {summary: unknown}).summary, {dailyPlayers: [], leaderboardEntries: 2, feedbackMessages: 1});
});

test('admin notice changes require the session and reject oversized text', async () => {
  globalThis.fetch = async () => new Response('true', {status: 200});
  const login = new MockResponse();
  await handler({method: 'POST', headers: baseHeaders, body: {action: 'login', password: process.env.ADMIN_PASSWORD}} as never, login as never);
  const cookie = String(login.headers['Set-Cookie']).split(';')[0];

  const savedBody: {value: Record<string, unknown> | null} = {value: null};
  globalThis.fetch = async (_input, init) => {
    savedBody.value = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Response.json([savedBody.value]);
  };
  const tooLong = new MockResponse();
  await handler({method: 'PATCH', headers: {...baseHeaders, cookie}, body: {title: 'x'.repeat(91), message: 'Notice', active: true}} as never, tooLong as never);
  assert.equal(tooLong.code, 400);
  assert.equal(savedBody.value, null);

  const update = new MockResponse();
  await handler({method: 'PATCH', headers: {...baseHeaders, cookie}, body: {title: ' Update ', message: '<b>Plain text only</b>', active: true}} as never, update as never);
  assert.equal(update.code, 200);
  const persisted = savedBody.value as Record<string, unknown> | null;
  assert.equal(persisted?.title, 'Update');
  assert.equal(persisted?.message, '<b>Plain text only</b>');
});
