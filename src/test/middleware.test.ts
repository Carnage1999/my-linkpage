import { afterEach, describe, expect, it } from 'vitest'
import { createToken } from '../../api/stats/_token'
import middleware from '../../middleware'

const ORIGIN = 'https://link.example'

function request(path: string, init?: RequestInit) {
  return new Request(`${ORIGIN}${path}`, init)
}

function passed(response: Response) {
  expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  expect(response.headers.get('x-middleware-next')).toBe('1')
}

function rewrittenTo(response: Response, path: string) {
  expect(response.headers.get('x-middleware-next')).toBeNull()
  expect(response.headers.get('x-middleware-rewrite')).toBe(`${ORIGIN}${path}`)
}

describe('site config middleware cache key', () => {
  afterEach(() => {
    delete process.env.STATS_PASSWORD
    delete process.env.STATS_SECRET
  })

  it('lets a single 1-13 digit fresh through without a rewrite', async () => {
    for (const value of ['1', '1234567890123']) {
      passed(await middleware(request(`/api/site-config?fresh=${value}`)))
    }
  })

  it('rewrites an empty, non-numeric, overlong, or mixed fresh to the bare path', async () => {
    for (const query of ['fresh=', 'fresh=abc', 'fresh=1a', 'fresh=12345678901234', 'fresh=1&v=1', 'utm_source=newsletter']) {
      rewrittenTo(await middleware(request(`/api/site-config?${query}`)), '/api/site-config')
    }
  })

  it('keeps a sole v token and rewrites a v query without one', async () => {
    process.env.STATS_PASSWORD = 'persist-secret'
    process.env.STATS_SECRET = 'middleware-stats-secret-value-32ch'
    const token = await createToken()
    passed(await middleware(request('/api/site-config?v=99', { headers: { Authorization: `Bearer ${token}` } })))
    rewrittenTo(await middleware(request('/api/site-config?v=99')), '/api/site-config')
    rewrittenTo(await middleware(request('/api/site-config?v=')), '/api/site-config')
    rewrittenTo(
      await middleware(request(`/api/site-config?v=99&utm=1`, { headers: { Authorization: `Bearer ${token}` } })),
      '/api/site-config',
    )
  })

  it('still rewrites fresh on scripts and drops it from og', async () => {
    rewrittenTo(await middleware(request('/api/stats/scripts?fresh=1')), '/api/stats/scripts')
    rewrittenTo(await middleware(request('/api/og?fresh=1')), '/api/og')
    passed(await middleware(request('/api/og?lng=en')))
    rewrittenTo(await middleware(request('/api/og?lng=en&utm=1')), '/api/og')
  })

  it('does not rewrite a save', async () => {
    passed(await middleware(request('/api/site-config?fresh=1', { method: 'PUT' })))
  })
})
