// Only public discovery GETs use this policy. Writes must never be replayed.
export const STARTUP_TIMEOUT_MS = 45_000;
export const STARTUP_BUDGET_MS = 135_000;
const TEMPORARY_STATUSES = new Set([408, 425, 429, 502, 503, 504]);
const UNAVAILABLE = 'Máy chủ chưa phản hồi sau khi thử kết nối. Bạn có thể thử lại sau ít giây.';

interface StartupPolicy {
  timeoutMs?: number;
  attempts?: number;
  retryDelayMs?: number;
  budgetMs?: number;
  fetcher?: typeof fetch;
}

function pause(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      reject(new DOMException('Request canceled', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

export async function fetchStartupResource(
  url: string,
  init: RequestInit = {},
  policy: StartupPolicy = {},
): Promise<Response> {
  const fetcher = policy.fetcher ?? fetch;
  if ((init.method ?? 'GET').toUpperCase() !== 'GET') return fetcher(url, init);

  const deadline = Date.now() + (policy.budgetMs ?? STARTUP_BUDGET_MS);
  const attempts = policy.attempts ?? Infinity;
  for (let attempt = 0; attempt < attempts && Date.now() < deadline; attempt++) {
    if (init.signal?.aborted) throw new DOMException('Request canceled', 'AbortError');
    const controller = new AbortController();
    const abort = () => controller.abort();
    init.signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, Math.min(policy.timeoutMs ?? STARTUP_TIMEOUT_MS, deadline - Date.now()));
    try {
      const response = await fetcher(url, { ...init, signal: controller.signal });
      const wakingPage = response.ok && !response.headers.get('content-type')?.includes('application/json');
      if (!TEMPORARY_STATUSES.has(response.status) && !wakingPage) return response;
      // Render can return its HTML wake-up page before the Java API is ready.
      await response.body?.cancel();
    } catch (error) {
      if (init.signal?.aborted) throw new DOMException('Request canceled', 'AbortError');
      if (!controller.signal.aborted && !(error instanceof TypeError)) throw error;
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener('abort', abort);
    }
    const remaining = deadline - Date.now();
    if (attempt + 1 < attempts && remaining > 0) {
      await pause(Math.min((policy.retryDelayMs ?? 5000) * Math.min(attempt + 1, 2), remaining), init.signal);
    }
  }
  throw new Error(UNAVAILABLE);
}
