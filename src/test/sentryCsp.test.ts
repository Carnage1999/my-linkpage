import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sentryConnect = 'https://*.ingest.us.sentry.io'
const contentSecurityPolicy =
  "default-src 'self'; script-src 'self' https://cloud.umami.is https://gc.zgo.at https://static.cloudflareinsights.com; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://cloud.umami.is https://api.umami.is https://gateway.umami.is https://*.goatcounter.com https://cloudflareinsights.com https://*.ingest.us.sentry.io; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
const hsts = 'max-age=31536000; includeSubDomains; preload'
const requiredNginxHeaders = [
  'Strict-Transport-Security',
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
]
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
const managePaths = ['/manage', '/manage/', '/manage/settings']

function connectSrc(csp: string): string {
  const match = csp.match(/connect-src ([^;]+)/)
  return match?.[1] ?? ''
}

function nginxLocationBlocks(conf: string): Array<{ header: string; body: string }> {
  const blocks: Array<{ header: string; body: string }> = []
  const matcher = /^\s*location\s+([^{]+)\{/gm
  let match: RegExpExecArray | null
  while ((match = matcher.exec(conf))) {
    const start = match.index + match[0].length
    let depth = 1
    let index = start
    while (index < conf.length && depth > 0) {
      if (conf[index] === '{') depth += 1
      if (conf[index] === '}') depth -= 1
      index += 1
    }
    blocks.push({ header: match[1]!.trim(), body: conf.slice(start, index - 1) })
  }
  return blocks
}

function vercelCsp(): string {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
  }
  return (
    vercel.headers[0]?.headers.find((header) => header.key === 'Content-Security-Policy')?.value ?? ''
  )
}

function headerValue(source: string, pattern: RegExp): string {
  return source.match(pattern)?.[1] ?? ''
}

describe('sentry CSP', () => {
  it('adds only the Sentry ingest host to connect-src', () => {
    const vite = readFileSync('vite.config.ts', 'utf8')
    for (const csp of [vercelCsp(), vite]) {
      expect(csp).toContain(sentryConnect)
      expect(connectSrc(csp)).toContain("'self'")
      expect(connectSrc(csp)).toContain('https://cloud.umami.is')
      for (const directive of lockedDirectives) expect(csp).toContain(directive)
      expect(csp).not.toContain("script-src 'self' 'unsafe-inline'")
      expect(csp).not.toContain('https://*.sentry.io')
    }
  })

  it('keeps the exact CSP policy in sync across hosting templates', () => {
    const nginx = readFileSync('nginx.conf', 'utf8')
    const customHttp = readFileSync('customHttp.yml', 'utf8')
    const firebase = JSON.parse(readFileSync('firebase.json', 'utf8')) as {
      hosting: { headers: Array<{ headers: Array<{ key: string; value: string }> }> }
    }
    const netlify = readFileSync('public/_headers', 'utf8')
    const htaccess = readFileSync('public/.htaccess', 'utf8')
    const vite = readFileSync('vite.config.ts', 'utf8')
    const firebaseCsp =
      firebase.hosting.headers
        .flatMap((rule) => rule.headers)
        .find((header) => header.key === 'Content-Security-Policy')?.value ?? ''

    const policies = [
      vercelCsp(),
      headerValue(vite, /contentSecurityPolicy =\s*"([^"]+)"/),
      ...nginxLocationBlocks(nginx).map(
        (block) => headerValue(block.body, /Content-Security-Policy "([^"]+)"/) || '',
      ),
      headerValue(customHttp, /key: 'Content-Security-Policy'\s+value: "([^"]+)"/),
      firebaseCsp,
      headerValue(netlify, /Content-Security-Policy: (.+)/),
      headerValue(htaccess, /Content-Security-Policy "([^"]+)"/),
    ]

    expect(policies.length).toBeGreaterThanOrEqual(7)
    for (const policy of policies) {
      expect(policy).toBe(contentSecurityPolicy)
      expect(policy).toContain(sentryConnect)
    }
  })

  it('emits CSP and HSTS in every nginx location block', () => {
    const nginx = readFileSync('nginx.conf', 'utf8')
    const blocks = nginxLocationBlocks(nginx)
    const headers = blocks.map((block) => block.header)
    expect(headers).toEqual(expect.arrayContaining(['/assets/', '~ ^/manage(/|$)', '/']))
    for (const block of blocks) {
      for (const name of requiredNginxHeaders) {
        expect(block.body).toContain(`add_header ${name}`)
      }
      expect(block.body).toContain(contentSecurityPolicy)
      expect(block.body).toContain(hsts)
    }
  })

  it('covers /manage, /manage/, and /manage/* on Vercel, nginx, Amplify, and Apache', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      headers: Array<{ source: string }>
    }
    const nginx = readFileSync('nginx.conf', 'utf8')
    const customHttp = readFileSync('customHttp.yml', 'utf8')
    const htaccess = readFileSync('public/.htaccess', 'utf8')
    expect(vercel.headers.map((rule) => rule.source)).toContain('/manage(.*)')
    expect(nginx).toContain('location ~ ^/manage(/|$)')
    expect(customHttp).toContain("pattern: '/manage'")
    expect(customHttp).toContain("pattern: '/manage/'")
    expect(customHttp).toContain("pattern: '/manage/*'")
    expect(htaccess).toContain('SetEnvIf Request_URI "^/manage(/|$)" manage_page')

    const vercelManage = /^\/manage(.*)$/
    const nginxManage = /^\/manage(\/|$)/
    const apacheManage = /^\/manage(\/|$)/
    for (const path of managePaths) {
      expect(vercelManage.test(path)).toBe(true)
      expect(nginxManage.test(path)).toBe(true)
      expect(apacheManage.test(path)).toBe(true)
    }
    expect(nginxManage.test('/management')).toBe(false)
    expect(apacheManage.test('/management')).toBe(false)
  })
})
