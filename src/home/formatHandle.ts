/**
 * Compact link handle: drop the http(s) scheme and a trailing slash.
 * `https://github.com/Carnage1999` becomes `github.com/Carnage1999`.
 */
export function formatHandle(url: string): string {
  const trimmed = url.trim()
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const path =
        parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
      return `${parsed.host}${path}${parsed.search}${parsed.hash}`
    }
  } catch {
    /* Keep a best-effort strip for values that are not absolute URLs. */
  }
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}
