import assert from 'node:assert/strict';
import test from 'node:test';

process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-role-key';
const {default: handler} = await import('../../api/analytics');

class MockResponse {
  code = 200;
  headers: Record<string, string> = {};
  status(code: number) { this.code = code; return this; }
  setHeader(name: string, value: string) { this.headers[name] = value; }
  json() {}
  end() {}
}

const originalFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = originalFetch; });

test('daily-player endpoint validates origin and sends only keyed hashes upstream', async () => {
  const visitorId = '123e4567-e89b-42d3-a456-426614174000';
  const payload: {value: Record<string, unknown> | null} = {value: null};
  globalThis.fetch = async (_input, init) => {
    payload.value = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response('true', {status: 200});
  };
  const response = new MockResponse();
  await handler({
    method: 'POST',
    headers: {origin: 'https://sirghurleishesh.vercel.app', host: 'sirghurleishesh.vercel.app', 'x-forwarded-for': '203.0.113.55'},
    body: {visitorId},
  } as never, response as never);
  assert.equal(response.code, 204);
  assert.notEqual(payload.value?.p_visitor_hash, visitorId);
  assert.equal(String(payload.value?.p_visitor_hash).length, 64);
  assert.equal(String(payload.value?.p_network_hash).length, 64);
  assert.equal(JSON.stringify(payload.value).includes('203.0.113.55'), false);
});

test('daily-player endpoint rejects malformed IDs before database access', async () => {
  let requests = 0;
  globalThis.fetch = async () => { requests++; return new Response('true'); };
  const response = new MockResponse();
  await handler({
    method: 'POST',
    headers: {origin: 'https://sirghurleishesh.vercel.app', host: 'sirghurleishesh.vercel.app'},
    body: {visitorId: '<script>alert(1)</script>'},
  } as never, response as never);
  assert.equal(response.code, 400);
  assert.equal(requests, 0);
});
