import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sentryConnect = 'https://*.ingest.us.sentry.io'
const lockedDirectives = [
  "script-src 'self' https://cloud.umami.is https://gc.zgo.at https://static.cloudflareinsights.com",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
]

function connectSrc(csp: string): string {
  const match = csp.match(/connect-src ([^;]+)/)
  return match?.[1] ?? ''
}

describe('sentry CSP', () => {
  it('adds only the Sentry ingest host to connect-src', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>
    }
    const vercelCsp =
      vercel.headers[0]?.headers.find(
        (header) => header.key === 'Content-Security-Policy'
      )?.value ?? ''
    const vite = readFileSync('vite.config.ts', 'utf8')
    for (const csp of [vercelCsp, vite]) {
      expect(csp).toContain(sentryConnect)
      expect(connectSrc(csp)).toContain("'self'")
      expect(connectSrc(csp)).toContain('https://cloud.umami.is')
      for (const directive of lockedDirectives) expect(csp).toContain(directive)
      expect(csp).not.toContain("script-src 'self' 'unsafe-inline'")
      expect(csp).not.toContain('https://*.sentry.io')
    }
  })
})
