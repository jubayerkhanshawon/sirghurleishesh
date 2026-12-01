const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

type RetryOptions = {idempotent?: boolean; timeoutMs?: number; retries?: number};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Retries transient upstream failures only for safe reads or explicitly idempotent writes. */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: RetryOptions = {},
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(method);
  const retries = safeMethod || options.idempotent ? options.retries ?? 2 : 0;
  const timeoutMs = options.timeoutMs ?? 8_000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException('Upstream timed out.', 'TimeoutError')), timeoutMs);
    const originalSignal = init.signal;
    const abortFromCaller = () => controller.abort(originalSignal?.reason);
    if (originalSignal?.aborted) abortFromCaller();
    else originalSignal?.addEventListener('abort', abortFromCaller, {once: true});
    try {
      const response = await fetch(input, {...init, signal: controller.signal});
      if (attempt < retries && RETRYABLE_STATUS_CODES.has(response.status)) {
        const retryAfter = Number(response.headers.get('Retry-After'));
        await response.body?.cancel();
        await wait(Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 2_000)
          : 250 * (2 ** attempt) + Math.floor(Math.random() * 120));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (originalSignal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
      if (attempt >= retries) break;
      await wait(250 * (2 ** attempt) + Math.floor(Math.random() * 120));
    } finally {
      clearTimeout(timeout);
      originalSignal?.removeEventListener('abort', abortFromCaller);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Upstream request failed.');
}
