import * as Sentry from '@sentry/node'
import { sanitizedPath } from './_sentryScrub'
import { sentryInitOptions } from './_sentry'

const FLUSH_MS = 2000

type Handler = (request: Request) => Response | Promise<Response>

let initialized = false

function dsn(): string {
  return process.env.SENTRY_DSN?.trim() ?? ''
}

export async function initApiSentry(): Promise<boolean> {
  if (!dsn()) return false
  if (initialized) return true
  Sentry.init(sentryInitOptions() as Parameters<typeof Sentry.init>[0])
  initialized = true
  return true
}

export async function captureApiException(
  error: unknown,
  request: Request
): Promise<void> {
  if (!(await initApiSentry())) return
  Sentry.withScope((scope) => {
    scope.setTag('http.method', request.method)
    scope.setTag('http.path', sanitizedPath(request.url))
    scope.setContext('request', {
      method: request.method,
      path: sanitizedPath(request.url),
    })
    Sentry.captureException(error)
  })
  await Sentry.flush(FLUSH_MS)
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
        await Sentry.flush(FLUSH_MS)
      }
      return response
    } catch (error) {
      if (enabled) await captureApiException(error, request)
      throw error
    }
  }
}

export function resetApiSentryForTests(): void {
  initialized = false
}
