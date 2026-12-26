import {
  SENTRY_DATA_COLLECTION,
  beforeBreadcrumb,
  beforeSend,
  beforeSendTransaction,
  sanitizedPath,
} from './_sentryScrub'

const SECRET_ENV_NAMES = [
  'STATS_PASSWORD',
  'STATS_SECRET',
  'STATS_SECRET_PREVIOUS',
  'UPSTASH_REDIS_REST_TOKEN',
  'UMAMI_API_KEY',
  'UMAMI_PASSWORD',
  'GOATCOUNTER_API_KEY',
  'CLOUDFLARE_API_TOKEN',
  'SENTRY_AUTH_TOKEN',
] as const

type Handler = (request: Request) => Response | Promise<Response>

const pending: Promise<unknown>[] = []

function dsn(): string {
  return process.env.SENTRY_DSN?.trim() ?? ''
}

export function runtimeSecrets(): string[] {
  const values: string[] = []
  for (const name of SECRET_ENV_NAMES) {
    const value = process.env[name]
    if (typeof value === 'string' && value.length >= 4) values.push(value)
  }
  return values
}

function sentryEnvironment(): string {
  return (
    process.env.SENTRY_ENVIRONMENT ||
    process.env.VERCEL_ENV ||
    process.env.NODE_ENV ||
    'development'
  )
}

function sentryRelease(): string | undefined {
  return (
    process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA || undefined
  )
}

function requestContext(request: Request): { method: string; path: string } {
  return { method: request.method, path: sanitizedPath(request.url) }
}

function envelopeTarget(
  sentryDsn: string
): { url: string; publicKey: string } | null {
  try {
    const parsed = new URL(sentryDsn)
    const projectId = parsed.pathname.replace(/^\/+/, '')
    if (!parsed.username || !projectId) return null
    return {
      url: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      publicKey: parsed.username,
    }
  } catch {
    return null
  }
}

export function sentryInitOptions() {
  const secrets = runtimeSecrets()
  return {
    dsn: dsn(),
    environment: sentryEnvironment(),
    release: sentryRelease(),
    sendDefaultPii: false as const,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: sentryEnvironment() === 'production' ? 0.1 : 0,
    beforeSend: (event: unknown) => beforeSend(event, secrets),
    beforeSendTransaction: (event: unknown) =>
      beforeSendTransaction(event, secrets),
    beforeBreadcrumb: (breadcrumb: unknown) =>
      beforeBreadcrumb(breadcrumb, secrets),
  }
}

export async function initApiSentry(): Promise<boolean> {
  return Boolean(dsn())
}

async function sendEnvelope(error: unknown, request: Request): Promise<void> {
  const sentryDsn = dsn()
  const target = envelopeTarget(sentryDsn)
  if (!target) return
  const event = beforeSend(
    {
      event_id: crypto.randomUUID().replaceAll('-', ''),
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: 'error',
      environment: sentryEnvironment(),
      release: sentryRelease(),
      exception: {
        values: [
          {
            type: error instanceof Error ? error.name : 'Error',
            value: error instanceof Error ? error.message : String(error),
          },
        ],
      },
      request: {
        method: request.method,
        url: sanitizedPath(request.url),
      },
      tags: requestContext(request),
    },
    runtimeSecrets()
  )
  const envelope = `${JSON.stringify({ event_id: event.event_id, dsn: sentryDsn })}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify(event)}\n`
  const send = fetch(target.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${target.publicKey}, sentry_client=my-linkpage/1.0`,
    },
    body: envelope,
  }).then(
    () => undefined,
    () => undefined
  )
  pending.push(send)
  await send
}

export async function captureApiException(
  error: unknown,
  request: Request
): Promise<void> {
  if (!(await initApiSentry())) return
  await sendEnvelope(error, request)
}

async function flushApiSentry(): Promise<void> {
  if (pending.length === 0) return
  await Promise.all(pending.splice(0, pending.length))
}

export function withSentry(
  handler: Handler
): (request: Request) => Promise<Response> {
  return async (request: Request) => {
    const enabled = await initApiSentry()
    try {
      const response = await handler(request)
      if (enabled && response.status === 500) {
        await captureApiException(new Error('HTTP 500'), request)
      } else if (enabled) {
        await flushApiSentry()
      }
      return response
    } catch (error) {
      if (enabled) await captureApiException(error, request)
      throw error
    }
  }
}

export function resetApiSentryForTests(): void {
  pending.length = 0
}
