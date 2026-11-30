/**
 * Validates that external href targets use safe http: or https: protocols only.
 * Blocks javascript:, data:, vbscript:, and file: URI injection (CWE-79).
 */
export function safeHttpUrl(url, fallback = null) {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return fallback;
  }
  return fallback;
}
