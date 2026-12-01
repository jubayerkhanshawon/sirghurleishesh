export interface ApiRetryOptions {
  /** Set only for writes that are idempotent on the server (for example, a best-score upsert). */
  retryIdempotentWrite?: boolean;
  retries?: number;
  retryDelayMs?: number;
}

const RETRYABLE_STATUS_CODES = new Set([500, 502, 503, 504]);

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

/**
 * Retries safe reads after short network/server hiccups. Writes are never
 * retried unless their endpoint is explicitly known to be idempotent.
 */
export async function fetchGameApi(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: ApiRetryOptions = {}
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const canRetry = ['GET', 'HEAD', 'OPTIONS'].includes(method) || options.retryIdempotentWrite === true;
  const retries = canRetry ? Math.max(0, options.retries ?? 2) : 0;
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 300);
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(input, {
        ...init,
        cache: init.cache ?? 'no-store',
      });
      if (attempt < retries && RETRYABLE_STATUS_CODES.has(response.status)) {
        await response.body?.cancel();
        await wait(retryDelayMs * (attempt + 1));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt >= retries) break;
      await wait(retryDelayMs * (attempt + 1));
    }
  }

  if (lastError instanceof Error && lastError.name === 'AbortError') throw lastError;
  throw new Error('Could not reach the game server. Check your connection and try again.');
}
