import { afterEach, describe, expect, it, vi } from 'vitest'

const init = vi.fn()

vi.mock('@sentry/react', () => ({
  init,
  captureException: vi.fn(),
}))

describe('initSentry', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    init.mockReset()
    vi.resetModules()
  })

  it('no-ops when VITE_SENTRY_DSN is unset', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', '')
    const { initSentry, sentryEnabled } = await import('../lib/sentry')
    expect(initSentry()).toBe(false)
    expect(sentryEnabled()).toBe(false)
    expect(init).not.toHaveBeenCalled()
  })

  it('initializes with scrubbing and without default PII when the DSN is set', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://public@o0.ingest.us.sentry.io/1')
    vi.stubEnv('VITE_SENTRY_ENVIRONMENT', 'production')
    vi.stubEnv('VITE_SENTRY_RELEASE', 'abc123')
    const { initSentry } = await import('../lib/sentry')
    expect(initSentry()).toBe(true)
    expect(init).toHaveBeenCalledTimes(1)
    const options = init.mock.calls[0]?.[0] as {
      sendDefaultPii: boolean
      tracesSampleRate: number
      beforeSend: unknown
      beforeSendTransaction: unknown
      beforeBreadcrumb: unknown
      release?: string
      environment?: string
    }
    expect(options.sendDefaultPii).toBe(false)
    expect(options.tracesSampleRate).toBe(0.1)
    expect(options.release).toBe('abc123')
    expect(options.environment).toBe('production')
    expect(typeof options.beforeSend).toBe('function')
    expect(typeof options.beforeSendTransaction).toBe('function')
    expect(typeof options.beforeBreadcrumb).toBe('function')
  })
})
