import { afterEach, describe, expect, it } from 'vitest'
import { siteDocument as seedFile } from './fixtures/siteDocument'
import handler from '../../api/site-config'
import settingsHandler from '../../api/stats/settings'
import { __resetSettingsCache } from '../../api/stats/_settings'
import { validateSiteConfig } from '../../api/stats/_site-schema'
import { __resetSiteCache } from '../../api/stats/_site-store'
import { createToken } from '../../api/stats/_token'
import { __resetScriptCache } from '../../api/stats/scripts'
import { installMemoryRedis } from './memoryRedis'

const SETTINGS = {
  timezone: 'Asia/Taipei',
  defaultProvider: null,
  inject: { umami: false, goatcounter: false, cloudflare: false },
  umami: { apiUrl: '', websiteId: '', username: '' },
  goatcounter: { site: '' },
  cloudflare: { accountId: '', siteTag: '' },
}

function storedVersion(): number {
  const raw = JSON.parse(String(redisDocument())) as { version?: number }
  return raw.version ?? -1
}

let redis: ReturnType<typeof installMemoryRedis> | null = null

function redisDocument(): string {
  return String(redis?.store.get('site:config') ?? '')
}

describe('site document version', () => {
  afterEach(() => {
    redis?.restore()
    redis = null
    delete process.env.STATS_PASSWORD
    delete process.env.STATS_SECRET
    __resetSiteCache()
    __resetScriptCache()
    __resetSettingsCache()
  })

  it('increments version on manage save, settings save, and reset', async () => {
    process.env.STATS_PASSWORD = 'persist-secret'
    process.env.STATS_SECRET = 'site-version-stats-secret-32chars'
    redis = installMemoryRedis()
    const token = await createToken()
    const stored = validateSiteConfig(seedFile, 33)
    redis.store.set('site:config', JSON.stringify(stored))
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

    const saved = await handler(
      new Request('https://link.example/api/site-config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ ...stored, settings: SETTINGS, baseVersion: 33 }),
      }),
    )
    expect(saved.status).toBe(200)
    expect(storedVersion()).toBe(34)

    const settings = await settingsHandler(
      new Request('https://link.example/api/stats/settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ ...stored, settings: SETTINGS, baseVersion: 34 }),
      }),
    )
    expect(settings.status).toBe(200)
    expect(storedVersion()).toBe(35)

    redis.store.set('site:config', JSON.stringify(stored))
    __resetSiteCache()
    const reset = await handler(
      new Request('https://link.example/api/site-config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'reset', confirm: true, baseVersion: 33 }),
      }),
    )
    expect(reset.status).toBe(200)
    expect(storedVersion()).toBe(34)
  })
})
