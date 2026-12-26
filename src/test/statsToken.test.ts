import { afterEach, describe, expect, it, vi } from 'vitest'
import { createToken, timingSafeEqual, verifyPassword, verifyToken } from '../../api/stats/_token'

const SECRET = 'token-signing-stats-secret-32chars'

afterEach(() => {
  vi.useRealTimers()
  delete process.env.STATS_PASSWORD
  delete process.env.STATS_SECRET
})

describe('stats tokens', () => {
  it('rejects a token older than the 24-hour TOKEN_MAX_AGE', async () => {
    process.env.STATS_PASSWORD = 'dashboard-password'
    process.env.STATS_SECRET = SECRET
    const now = Date.now()
    vi.useFakeTimers()
    vi.setSystemTime(now - (24 * 60 * 60 * 1000 + 1))
    const token = await createToken()
    vi.setSystemTime(now)
    expect(await verifyToken(token)).toBe(false)
  })

  it('compares passwords of different lengths without a length short-circuit', async () => {
    process.env.STATS_PASSWORD = 'short'
    expect(await verifyPassword('short')).toBe(true)
    expect(await verifyPassword('x')).toBe(false)
    expect(await verifyPassword('a-much-longer-password-value')).toBe(false)
    expect(await timingSafeEqual('abc', 'abcd')).toBe(false)
    expect(await timingSafeEqual('same-value', 'same-value')).toBe(true)
  })
})
