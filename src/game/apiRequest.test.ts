import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchGameApi} from './apiRequest';

test('API read retries a transient network failure and disables browser caching', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    assert.equal(init?.cache, 'no-store');
    if (calls === 1) throw new TypeError('Failed to fetch');
    return new Response('{}', {status: 200});
  }) as typeof fetch;
  try {
    const response = await fetchGameApi('/api/leaderboard', {}, {retryDelayMs: 0});
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('API mutations are not retried unless explicitly marked idempotent', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    throw new TypeError('Failed to fetch');
  }) as typeof fetch;
  try {
    await assert.rejects(fetchGameApi('/api/feedback', {method: 'POST'}, {retryDelayMs: 0}), /Could not reach the game server/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('API reads retry transient server errors', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response('{}', {status: calls === 1 ? 503 : 200});
  }) as typeof fetch;
  try {
    const response = await fetchGameApi('/api/admin', {}, {retryDelayMs: 0});
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
