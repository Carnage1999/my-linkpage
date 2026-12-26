import * as Sentry from '@sentry/react'
import {
  SENTRY_DATA_COLLECTION,
  beforeBreadcrumb,
  beforeSend,
  beforeSendTransaction,
} from './sentryScrub'

let initialized = false

function readEnv(
  name: 'VITE_SENTRY_DSN' | 'VITE_SENTRY_RELEASE' | 'VITE_SENTRY_ENVIRONMENT'
): string {
  const value = import.meta.env[name]
  return typeof value === 'string' ? value.trim() : ''
}

export function sentryEnabled(): boolean {
  return initialized
}

export function initSentry(): boolean {
  const dsn = readEnv('VITE_SENTRY_DSN')
  if (!dsn) return false
  if (initialized) return true

  const environment = readEnv('VITE_SENTRY_ENVIRONMENT') || import.meta.env.MODE
  const release = readEnv('VITE_SENTRY_RELEASE') || undefined

  Sentry.init({
    dsn,
    environment,
    release,
    sendDefaultPii: false,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: environment === 'production' ? 0.1 : 0,
    beforeSend: (event) => beforeSend(event),
    beforeSendTransaction: (event) => beforeSendTransaction(event),
    beforeBreadcrumb: (breadcrumb) => beforeBreadcrumb(breadcrumb),
  } as Parameters<typeof Sentry.init>[0])

  initialized = true
  return true
}

export function captureUiException(error: unknown): void {
  if (!initialized) return
  Sentry.captureException(error)
}
