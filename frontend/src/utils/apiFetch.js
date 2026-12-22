// Keep the deadline active while the response body is being downloaded too.
// Writes are deliberately not retried or timed out: they may already be saved.
export default function apiFetch(url, options = {}, timeoutMs = 30000) {
  const method = (options.method || 'GET').toUpperCase();
  const isRead = method === 'GET' || String(url).endsWith('/auth/me');
  if (!isRead) return globalThis.fetch(url, options);
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
  return globalThis.fetch(url, { ...options, signal });
}
