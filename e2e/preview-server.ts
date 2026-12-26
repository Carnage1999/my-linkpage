/**
 * Serves the built site and a test fixture at /api/site-config.
 * The fixture is test-only. Production reads Redis.
 * The public handler rate-limits reads, which a full Playwright run exceeds.
 */

import { createServer } from 'node:http'
import { readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { validateSiteConfig } from '../api/stats/_site-schema'
import { siteDocument } from '../src/test/fixtures/siteDocument'

const dist = join(import.meta.dirname, '../dist')
const payload = JSON.stringify({
  ...validateSiteConfig(siteDocument, 31),
  scripts: { umami: null, goatcounter: null, cloudflare: null },
})

const securityHeaders = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy':
    "default-src 'self'; script-src 'self' https://cloud.umami.is https://gc.zgo.at https://static.cloudflareinsights.com; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://cloud.umami.is https://api.umami.is https://gateway.umami.is https://*.goatcounter.com https://cloudflareinsights.com https://*.ingest.us.sentry.io; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
}

const server = createServer((incoming, outgoing) => {
  const url = new URL(incoming.url ?? '/', 'http://127.0.0.1')
  if (url.pathname === '/api/site-config') {
    outgoing.writeHead(200, {
      'content-type': 'application/json',
      'cache-control': 'no-cache',
      etag: '"site-fixture"',
    })
    outgoing.end(payload)
    return
  }

  const relative = normalize(url.pathname === '/' ? 'index.html' : url.pathname.slice(1))
  if (relative.startsWith('..')) {
    outgoing.writeHead(404)
    outgoing.end('missing')
    return
  }
  const file = join(dist, relative)
  try {
    const data = readFileSync(file)
    statSync(file)
    outgoing.writeHead(200, {
      ...securityHeaders,
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': relative === 'index.html' ? 'no-store' : 'no-cache',
    })
    outgoing.end(data)
  } catch {
    if (!outgoing.headersSent) {
      const fallback = readFileSync(join(dist, 'index.html'))
      outgoing.writeHead(200, {
        ...securityHeaders,
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      })
      outgoing.end(fallback)
      return
    }
    outgoing.end('missing')
  }
})

server.listen(4173, () => {
  console.log('preview server on http://localhost:4173')
})
