import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const init = vi.fn()
const captureException = vi.fn()
const flush = vi.fn(async () => true)
const withScope = vi.fn(
  (
    callback: (scope: {
      setTag: typeof vi.fn
      setContext: typeof vi.fn
    }) => void
  ) => {
    callback({ setTag: vi.fn(), setContext: vi.fn() })
  }
)

vi.mock('@sentry/node', () => ({
  init,
  captureException,
  flush,
  withScope,
}))

describe('api sentry wrapper', () => {
  beforeEach(() => {
    init.mockReset()
    captureException.mockReset()
    flush.mockReset()
    flush.mockResolvedValue(true)
    withScope.mockClear()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 200 }))
    )
  })

  afterEach(async () => {
    delete process.env.SENTRY_DSN
    const edge = await import('../../api/_sentry')
    const node = await import('../../api/_sentryNode')
    edge.resetApiSentryForTests()
    node.resetApiSentryForTests()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('no-ops when SENTRY_DSN is unset and preserves the handler response', async () => {
    const { withSentry, resetApiSentryForTests } =
      await import('../../api/_sentry')
    resetApiSentryForTests()
    const handler = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 })
    )
    const response = await withSentry(handler)(
      new Request('https://link.example/api/stats/check')
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(fetch).not.toHaveBeenCalled()
    expect(init).not.toHaveBeenCalled()
  })

  it('captures thrown errors on the Edge wrapper and preserves handler throws', async () => {
    process.env.SENTRY_DSN = 'https://public@o0.ingest.us.sentry.io/1'
    const { withSentry, resetApiSentryForTests, sentryInitOptions } =
      await import('../../api/_sentry')
    resetApiSentryForTests()
    expect(sentryInitOptions().sendDefaultPii).toBe(false)
    const handler = vi.fn(async () => {
      throw new Error('boom')
    })
    await expect(
      withSentry(handler)(
        new Request('https://link.example/api/stats/data?token=secret')
      )
    ).rejects.toThrow('boom')
    expect(fetch).toHaveBeenCalled()
    const [, initArg] = (fetch as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0] as [string, RequestInit]
    expect(String(initArg.body)).toContain('boom')
    expect(String(initArg.body)).not.toContain('secret')
  })

  it('redacts runtime secrets that appear in an Edge exception message', async () => {
    process.env.SENTRY_DSN = 'https://public@o0.ingest.us.sentry.io/1'
    process.env.STATS_PASSWORD = 'runtime-stats-password'
    process.env.STATS_SECRET = 'runtime-stats-secret-value-32chars'
    process.env.STATS_SECRET_PREVIOUS = 'runtime-previous-secret-32chars'
    const { withSentry, resetApiSentryForTests } =
      await import('../../api/_sentry')
    resetApiSentryForTests()
    const handler = vi.fn(async () => {
      throw new Error(
        `boom ${process.env.STATS_PASSWORD} ${process.env.STATS_SECRET} ${process.env.STATS_SECRET_PREVIOUS}`
      )
    })
    await expect(
      withSentry(handler)(new Request('https://link.example/api/stats/data'))
    ).rejects.toThrow(/boom/)
    const [, initArg] = (fetch as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0] as [string, RequestInit]
    const payload = String(initArg.body)
    expect(payload).toContain('[Filtered]')
    expect(payload).not.toContain('runtime-stats-password')
    expect(payload).not.toContain('runtime-stats-secret-value-32chars')
    expect(payload).not.toContain('runtime-previous-secret-32chars')
    delete process.env.STATS_PASSWORD
    delete process.env.STATS_SECRET
    delete process.env.STATS_SECRET_PREVIOUS
  })

  it('captures HTTP 500 responses without changing the body', async () => {
    process.env.SENTRY_DSN = 'https://public@o0.ingest.us.sentry.io/1'
    const { withSentry, resetApiSentryForTests } =
      await import('../../api/_sentry')
    resetApiSentryForTests()
    const handler = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: 'Internal error' }), {
          status: 500,
        })
    )
    const response = await withSentry(handler)(
      new Request('https://link.example/api/site-config', { method: 'PUT' })
    )
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Internal error' })
    expect(fetch).toHaveBeenCalled()
  })

  it('uses the Node SDK on the OG wrapper, flushing after capture', async () => {
    process.env.SENTRY_DSN = 'https://public@o0.ingest.us.sentry.io/1'
    const { withSentry, resetApiSentryForTests } =
      await import('../../api/_sentryNode')
    resetApiSentryForTests()
    const handler = vi.fn(async () => {
      throw new Error('og boom')
    })
    await expect(
      withSentry(handler)(new Request('https://link.example/api/og'))
    ).rejects.toThrow('og boom')
    expect(init).toHaveBeenCalled()
    const options = init.mock.calls[0]?.[0] as {
      sendDefaultPii: boolean
      beforeSend: unknown
    }
    expect(options.sendDefaultPii).toBe(false)
    expect(typeof options.beforeSend).toBe('function')
    expect(captureException).toHaveBeenCalled()
    expect(flush).toHaveBeenCalledWith(2000)
    expect(init.mock.calls[0]?.[0]).toMatchObject({ tracesSampleRate: 0 })
  })

  it('passes an AbortSignal to Edge fetch and ignores send timeouts', async () => {
    process.env.SENTRY_DSN = 'https://public@o0.ingest.us.sentry.io/1'
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () => {
        throw new DOMException('The operation was aborted.', 'TimeoutError')
      }
    )
    vi.stubGlobal('fetch', fetchMock)
    try {
      const { withSentry, resetApiSentryForTests } =
        await import('../../api/_sentry')
      resetApiSentryForTests()
      const handler = vi.fn(async () => {
        throw new Error('edge timeout boom')
      })
      await expect(
        withSentry(handler)(new Request('https://link.example/api/stats/data'))
      ).rejects.toThrow('edge timeout boom')
      expect(timeoutSpy).toHaveBeenCalledWith(2000)
      expect(fetchMock).toHaveBeenCalled()
      expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal)
    } finally {
      timeoutSpy.mockRestore()
    }
  })

  it('does not flush Node Sentry on HTTP 200 and does flush on 500', async () => {
    process.env.SENTRY_DSN = 'https://public@o0.ingest.us.sentry.io/1'
    const { withSentry, resetApiSentryForTests } =
      await import('../../api/_sentryNode')
    resetApiSentryForTests()
    const ok = await withSentry(async () => new Response('ok', { status: 200 }))(
      new Request('https://link.example/api/og')
    )
    expect(ok.status).toBe(200)
    expect(flush).not.toHaveBeenCalled()

    const failed = await withSentry(
      async () => new Response('nope', { status: 500 })
    )(new Request('https://link.example/api/og'))
    expect(failed.status).toBe(500)
    expect(flush).toHaveBeenCalledWith(2000)
  })
})
