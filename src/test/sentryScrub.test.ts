import { afterEach, describe, expect, it } from 'vitest'
import {
  beforeBreadcrumb,
  beforeSend,
  beforeSendTransaction,
} from '../lib/sentryScrub'
import { runtimeSecrets } from '../../api/_sentry'

describe('sentry scrubbing', () => {
  afterEach(() => {
    delete process.env.STATS_PASSWORD
    delete process.env.STATS_SECRET
    delete process.env.UPSTASH_REDIS_REST_TOKEN
    delete process.env.UMAMI_API_KEY
    delete process.env.UMAMI_PASSWORD
    delete process.env.GOATCOUNTER_API_KEY
    delete process.env.CLOUDFLARE_API_TOKEN
    delete process.env.SENTRY_AUTH_TOKEN
    delete process.env.STATS_SECRET_PREVIOUS
  })

  it('redacts sensitive headers, cookies, query tokens, and nested extras without dropping the event', () => {
    const event = beforeSend({
      message: 'save failed for /api/stats/settings',
      exception: { values: [{ type: 'Error', value: 'disk full' }] },
      request: {
        method: 'PUT',
        url: 'https://link.example/api/stats/settings?token=abc123&view=overview',
        headers: {
          Authorization: 'Bearer super-secret-token',
          Cookie: 'stats_session=cookie-value',
          'Set-Cookie': 'stats_session=cookie-value',
          'X-Api-Key': 'umami-key',
          'X-Umami-Api-Key': 'umami-key',
          Accept: 'application/json',
        },
        cookies: { stats_session: 'cookie-value' },
        query_string: 'password=hunter2&days=30',
        data: { password: 'hunter2', site: { name: 'Wang' } },
      },
      extra: {
        nested: { api_key: 'abc', route: '/manage' },
        authorization: 'Bearer abc',
      },
      contexts: { session: { token: 'xyz' }, trace: { trace_id: 'keep-me' } },
    })

    expect(event).toBeTruthy()
    expect(event.message).toBe('save failed for /api/stats/settings')
    expect(event.exception.values[0]?.value).toBe('disk full')
    expect(event.request.headers.Authorization).toBe('[Filtered]')
    expect(event.request.headers.Cookie).toBe('[Filtered]')
    expect(event.request.headers['Set-Cookie']).toBe('[Filtered]')
    expect(event.request.headers['X-Api-Key']).toBe('[Filtered]')
    expect(event.request.headers['X-Umami-Api-Key']).toBe('[Filtered]')
    expect(event.request.headers.Accept).toBe('application/json')
    expect(event.request.cookies).toEqual({ stats_session: '[Filtered]' })
    expect(decodeURIComponent(String(event.request.query_string))).toContain(
      '[Filtered]'
    )
    expect(String(event.request.query_string)).toContain('days=30')
    expect(event.request.url).toContain('view=overview')
    expect(event.request.url).not.toContain('abc123')
    expect(event.request.data).toEqual({
      password: '[Filtered]',
      site: { name: 'Wang' },
    })
    expect(event.extra.nested).toEqual({
      api_key: '[Filtered]',
      route: '/manage',
    })
    expect(event.contexts.session).toBe('[Filtered]')
    expect(event.contexts.trace).toEqual({ trace_id: 'keep-me' })
  })

  it('redacts bearer, basic, jwt, dsn, and credentialed urls in messages and breadcrumbs', () => {
    const event = beforeSend({
      message:
        'upstream Bearer tok_live_123 Basic dXNlcjpwYXNz jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature https://alice:secret@cdn.example/path https://publickey123@o1.ingest.us.sentry.io/42',
    })
    expect(event.message).toContain('Bearer [Filtered]')
    expect(event.message).toContain('Basic [Filtered]')
    expect(event.message).not.toContain('tok_live_123')
    expect(event.message).not.toContain('dXNlcjpwYXNz')
    expect(event.message).not.toContain('eyJhbGciOiJIUzI1NiJ9')
    expect(event.message).not.toContain('alice:secret')
    expect(event.message).not.toContain('publickey123')

    const crumb = beforeBreadcrumb({
      message: 'GET https://user:pass@api.example/v1?api_key=abcd',
      data: { authorization: 'Bearer abc', url: '/api/stats/data' },
    })
    expect(crumb.message).not.toContain('user:pass')
    expect(crumb.message).not.toContain('abcd')
    expect(crumb.data.authorization).toBe('[Filtered]')
    expect(crumb.data.url).toBe('/api/stats/data')
  })

  it('redacts runtime Node secrets and keeps non-sensitive route metadata', () => {
    process.env.STATS_PASSWORD = 'stats-pass'
    process.env.STATS_SECRET = 'stats-secret'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'upstash-token'
    process.env.UMAMI_API_KEY = 'umami-key-1'
    process.env.UMAMI_PASSWORD = 'umami-pass'
    process.env.GOATCOUNTER_API_KEY = 'goat-key-1'
    process.env.CLOUDFLARE_API_TOKEN = 'cf-token-1'
    process.env.SENTRY_AUTH_TOKEN = 'sntrys_auth'
    const secrets = runtimeSecrets()
    const event = beforeSendTransaction(
      {
        message:
          'redis upstash-token stats-pass stats-secret umami-key-1 umami-pass goat-key-1 cf-token-1 sntrys_auth',
        transaction: 'PUT /api/stats/settings',
        extra: { path: '/api/stats/settings', tokenValue: 'upstash-token' },
      },
      secrets
    )
    expect(event.message).not.toContain('upstash-token')
    expect(event.message).not.toContain('stats-pass')
    expect(event.message).not.toContain('umami-pass')
    expect(event.message).toContain('[Filtered]')
    expect(event.transaction).toBe('PUT /api/stats/settings')
    expect(event.extra.path).toBe('/api/stats/settings')
    expect(event.extra.tokenValue).toBe('[Filtered]')
  })

  it('scrubs stack frame locals and sensitive URL hash parameters', () => {
    const event = beforeSend({
      exception: {
        values: [
          {
            type: 'Error',
            value: 'save failed',
            stacktrace: {
              frames: [
                {
                  filename: 'api/stats/settings.ts',
                  function: 'commitManagedConfig',
                  vars: {
                    password: 'frame-password',
                    token: 'frame-token',
                    nested: { api_key: 'frame-key', route: '/manage' },
                    safe: 'keep-me',
                  },
                },
              ],
            },
          },
        ],
      },
      request: {
        url: 'https://link.example/manage#access_token=hash-secret&tab=data',
      },
    })

    const frame = event.exception.values[0]?.stacktrace.frames[0]
    expect(frame.vars).toEqual({
      password: '[Filtered]',
      token: '[Filtered]',
      nested: { api_key: '[Filtered]', route: '/manage' },
      safe: 'keep-me',
    })
    expect(event.request.url).not.toContain('hash-secret')
    expect(decodeURIComponent(event.request.url)).toContain('[Filtered]')
    expect(event.request.url).toContain('tab=data')

    const hashed = beforeSend({
      message:
        'redirect https://link.example/callback#token=abc123&password=hunter2&secret=shh&view=ok',
    })
    expect(hashed.message).not.toContain('abc123')
    expect(hashed.message).not.toContain('hunter2')
    expect(hashed.message).not.toContain('shh')
    expect(hashed.message).toContain('view=ok')
  })
})
