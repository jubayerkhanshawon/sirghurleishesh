export interface ApiRetryOptions {
  /** Set only for writes that are idempotent on the server (for example, a best-score upsert). */
  retryIdempotentWrite?: boolean;
  retries?: number;
  retryDelayMs?: number;
}

export async function readGameApiJson<T>(response: Response): Promise<T> {
  const body = await response.text();
  try {
    return JSON.parse(body) as T;
  } catch {
    if (!response.ok) {
      throw new Error(`Game service is temporarily unavailable (HTTP ${response.status}). Please try again.`);
    }
    throw new Error('Game service returned an invalid response. Please try again.');
  }
}

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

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
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 350);
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => {
      controller.abort(new DOMException('Game server request timed out.', 'TimeoutError'));
    }, 12_000);
    const parentSignal = init.signal;
    const abortFromParent = () => controller.abort(parentSignal?.reason);
    if (parentSignal?.aborted) abortFromParent();
    else parentSignal?.addEventListener('abort', abortFromParent, {once: true});
    try {
      const response = await fetch(input, {
        ...init,
        signal: controller.signal,
        cache: init.cache ?? 'no-store',
      });
      if (attempt < retries && RETRYABLE_STATUS_CODES.has(response.status)) {
        const retryAfter = Number(response.headers.get('Retry-After'));
        await response.body?.cancel();
        await wait(Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 2_000)
          : retryDelayMs * (2 ** attempt) + Math.floor(Math.random() * 150));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (parentSignal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
      if (attempt >= retries) break;
      await wait(retryDelayMs * (2 ** attempt) + Math.floor(Math.random() * 150));
    } finally {
      globalThis.clearTimeout(timeoutId);
      parentSignal?.removeEventListener('abort', abortFromParent);
    }
  }

  if (lastError instanceof Error && lastError.name === 'AbortError') throw lastError;
  throw new Error('Could not reach the game server. Check your connection and try again.');
}
