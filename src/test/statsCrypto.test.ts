import { afterEach, describe, expect, it, vi } from 'vitest'
import { decryptJson, encryptJson, STATS_SETTINGS_AAD } from '../../api/stats/_crypto'
import { commitManagedConfig, __resetSettingsCache } from '../../api/stats/_settings'
import { validateSiteConfig } from '../../api/stats/_site-schema'
import { __resetSiteCache } from '../../api/stats/_site-store'
import { siteDocument as seedFile } from './fixtures/siteDocument'
import { installMemoryRedis } from './memoryRedis'

const PRIMARY = 'primary-stats-secret-value-32chars'
const PREVIOUS = 'previous-stats-secret-value-32char'
const SHORT = 'too-short-to-use-as-secret'

afterEach(() => {
  delete process.env.STATS_SECRET
  delete process.env.STATS_SECRET_PREVIOUS
  delete process.env.STATS_PASSWORD
  __resetSettingsCache()
  __resetSiteCache()
  vi.restoreAllMocks()
})

describe('stats crypto', () => {
  it('rejects encryption and decryption when STATS_SECRET is missing or shorter than 32 characters', async () => {
    await expect(encryptJson({ goatcounterApiKey: 'abc' })).rejects.toThrow(/STATS_SECRET/)
    await expect(decryptJson('aaaa.bbbb')).resolves.toBeNull()

    process.env.STATS_SECRET = SHORT
    await expect(encryptJson({ goatcounterApiKey: 'abc' })).rejects.toThrow(/STATS_SECRET/)
    await expect(decryptJson('aaaa.bbbb')).resolves.toBeNull()
  })

  it('decrypts ciphertext written with the previous key and re-encrypts with the primary key', async () => {
    process.env.STATS_SECRET = PREVIOUS
    const legacy = await encryptJson({ goatcounterApiKey: 'rotated-key' })

    process.env.STATS_SECRET = PRIMARY
    process.env.STATS_SECRET_PREVIOUS = PREVIOUS
    await expect(decryptJson(legacy)).resolves.toEqual({ goatcounterApiKey: 'rotated-key' })

    const redis = installMemoryRedis()
    redis.store.set('site:config', JSON.stringify(validateSiteConfig(seedFile, 4)))
    const saved = await commitManagedConfig({
      ...JSON.parse(String(redis.store.get('site:config'))),
      baseVersion: 4,
      settings: {
        timezone: 'Asia/Taipei',
        defaultProvider: null,
        inject: { umami: false, goatcounter: true, cloudflare: false },
        umami: { apiUrl: '', websiteId: '', username: '' },
        goatcounter: { site: 'hanche' },
        cloudflare: { accountId: '', siteTag: '' },
      },
      secrets: { goatcounterApiKey: 'rotated-key' },
    })
    expect(saved.effective.goatcounter?.apiKey).toBe('rotated-key')
    const stored = JSON.parse(String(redis.store.get('site:config'))) as { settings: { secrets: string } }

    delete process.env.STATS_SECRET_PREVIOUS
    await expect(decryptJson(stored.settings.secrets)).resolves.toEqual({ goatcounterApiKey: 'rotated-key' })

    process.env.STATS_SECRET = PREVIOUS
    await expect(decryptJson(stored.settings.secrets)).resolves.toBeNull()
    redis.restore()
  })

  it('fails decryption when the AAD, ciphertext, or tag is tampered with', async () => {
    process.env.STATS_SECRET = PRIMARY
    const payload = await encryptJson({ umamiApiKey: 'abc' }, STATS_SETTINGS_AAD)
    await expect(decryptJson(payload, 'other-field')).resolves.toBeNull()

    const [iv, cipher] = payload.split('.')
    const tamperedCipher = `${iv}.${cipher?.slice(0, -2)}aa`
    await expect(decryptJson(tamperedCipher)).resolves.toBeNull()

    const flipped = `${iv}.${cipher?.slice(0, -1)}${cipher?.endsWith('A') ? 'B' : 'A'}`
    await expect(decryptJson(flipped)).resolves.toBeNull()
  })

  it('logs a structured decrypt failure without secret values, plaintext, or raw tokens', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    process.env.STATS_SECRET = PRIMARY
    process.env.STATS_SECRET_PREVIOUS = PREVIOUS
    const payload = await encryptJson({ umamiPassword: 'plain-secret-value' })
    process.env.STATS_SECRET = 'another-primary-stats-secret-32ch'
    delete process.env.STATS_SECRET_PREVIOUS
    await expect(decryptJson(payload)).resolves.toBeNull()

    const logged = error.mock.calls.map((call) => call.map(String).join(' ')).join('\n')
    expect(logged).toContain('"scope":"stats-crypto"')
    expect(logged).toContain('"event":"decrypt_failed"')
    expect(logged).toContain('"reason":"decrypt_failed"')
    expect(logged).not.toContain(PRIMARY)
    expect(logged).not.toContain(PREVIOUS)
    expect(logged).not.toContain('plain-secret-value')
    expect(logged).not.toContain(payload)

    error.mockClear()
    delete process.env.STATS_SECRET
    await expect(decryptJson(payload)).resolves.toBeNull()
    const missing = error.mock.calls.map((call) => call.map(String).join(' ')).join('\n')
    expect(missing).toContain('"reason":"missing_secret"')
    expect(missing).not.toContain(payload)
    expect(missing).not.toContain(PRIMARY)
  })

  it('logs invalid_payload for malformed ciphertext and decrypt_failed for a wrong key or tampered tag', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    process.env.STATS_SECRET = PRIMARY
    await expect(decryptJson('not-a-valid-payload')).resolves.toBeNull()
    await expect(decryptJson('aaaa.bbbb')).resolves.toBeNull()
    const malformed = error.mock.calls.map((call) => call.map(String).join(' ')).join('\n')
    expect(malformed).toContain('"reason":"invalid_payload"')
    expect(malformed).not.toContain('"reason":"decrypt_failed"')
    expect(malformed).not.toContain(PRIMARY)

    error.mockClear()
    const payload = await encryptJson({ umamiPassword: 'plain-secret-value' })
    process.env.STATS_SECRET = 'another-primary-stats-secret-32ch'
    await expect(decryptJson(payload)).resolves.toBeNull()
    const [iv, cipher] = payload.split('.')
    process.env.STATS_SECRET = PRIMARY
    await expect(decryptJson(`${iv}.${cipher?.slice(0, -2)}aa`)).resolves.toBeNull()
    const failed = error.mock.calls.map((call) => call.map(String).join(' ')).join('\n')
    expect(failed).toContain('"reason":"decrypt_failed"')
    expect(failed).not.toContain('"reason":"invalid_payload"')
    expect(failed).not.toContain(PRIMARY)
    expect(failed).not.toContain('plain-secret-value')
    expect(failed).not.toContain(payload)
  })
})
