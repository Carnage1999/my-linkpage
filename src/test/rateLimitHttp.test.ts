import { afterEach, describe, expect, it } from 'vitest'
import siteConfig from '../../api/site-config'
import settings from '../../api/stats/settings'
import { __resetSiteCache } from '../../api/stats/_site-store'
import { createToken } from '../../api/stats/_token'
import { installMemoryRedis } from './memoryRedis'

afterEach(() => {
  delete process.env.STATS_PASSWORD
  delete process.env.STATS_SECRET
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  __resetSiteCache()
})

async function untilLimited(send: () => Promise<Response>): Promise<Response> {
  let response = await send()
  for (let attempt = 0; attempt < 80 && response.status !== 429; attempt += 1) {
    response = await send()
  }
  return response
}

describe('rate-limited HTTP responses', () => {
  it('returns 429 no-store from the public site-config route', async () => {
    installMemoryRedis()
    const response = await untilLimited(() => siteConfig(new Request('https://link.example/api/site-config')))
    expect(response.status).toBe(429)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('returns 429 no-store from the site-config write route', async () => {
    process.env.STATS_PASSWORD = 'secret'
    process.env.STATS_SECRET = 'rate-limit-stats-secret-value-32c'
    installMemoryRedis()
    const token = await createToken()
    const response = await untilLimited(() =>
      siteConfig(
        new Request('https://link.example/api/site-config', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: '{}',
        }),
      ),
    )
    expect(response.status).toBe(429)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('returns 429 no-store from the settings write route', async () => {
    process.env.STATS_PASSWORD = 'secret'
    process.env.STATS_SECRET = 'rate-limit-stats-secret-value-32c'
    installMemoryRedis()
    const token = await createToken()
    const response = await untilLimited(() =>
      settings(
        new Request('https://link.example/api/stats/settings', {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: '{}',
        }),
      ),
    )
    expect(response.status).toBe(429)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  })
})
