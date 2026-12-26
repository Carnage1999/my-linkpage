const FILTERED = '[Filtered]'

const SENSITIVE_KEY =
  /pass(word)?|secret|token|api[-_]?key|auth(orization)?|cookie|session|credential|bearer|dsn/i

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-umami-api-key',
  'x-auth-token',
  'proxy-authorization',
])

const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._\-+=/]+/gi
const BASIC_PATTERN = /\bBasic\s+[A-Za-z0-9._\-+=/]+/gi
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9._-]+\.[A-Za-z0-9._-]+\b/g
const URL_USERINFO_PATTERN = /\b([a-z][a-z0-9+.-]*:\/\/)([^/\s?#]+@)/gi
const DSN_PATTERN =
  /\bhttps?:\/\/[A-Za-z0-9._-]+(?::[^@\s/]+)?@[A-Za-z0-9.-]*sentry\.io\/\d+/gi

export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as Array<
    | 'incomingRequest'
    | 'outgoingRequest'
    | 'incomingResponse'
    | 'outgoingResponse'
  >,
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
}

type HeaderMap = Record<string, unknown>

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function redactSecrets(value: string, secrets: readonly string[]): string {
  let next = value
  for (const secret of secrets) {
    if (secret.length < 4) continue
    if (next.includes(secret)) next = next.split(secret).join(FILTERED)
  }
  return next
}

export function redactString(
  value: string,
  secrets: readonly string[] = []
): string {
  let next = value
    .replace(DSN_PATTERN, FILTERED)
    .replace(BEARER_PATTERN, `Bearer ${FILTERED}`)
    .replace(BASIC_PATTERN, `Basic ${FILTERED}`)
    .replace(JWT_PATTERN, FILTERED)
    .replace(URL_USERINFO_PATTERN, `$1${FILTERED}@`)
  next = redactSecrets(next, secrets)
  return redactUrlQuery(next, secrets)
}

function redactUrlQuery(value: string, secrets: readonly string[]): string {
  return value.replace(/\bhttps?:\/\/[^\s]+/gi, (raw) => {
    try {
      const url = new URL(raw)
      let changed = false
      for (const key of url.searchParams.keys()) {
        if (!SENSITIVE_KEY.test(key)) continue
        url.searchParams.set(key, FILTERED)
        changed = true
      }
      const redactedHash = redactHashFragment(url.hash, secrets)
      if (redactedHash !== url.hash) {
        url.hash = redactedHash
        changed = true
      }
      return changed ? url.toString() : raw
    } catch {
      return redactSecrets(raw, secrets)
    }
  })
}

function redactQueryString(query: string, secrets: readonly string[]): string {
  const params = new URLSearchParams(
    query.startsWith('?') ? query.slice(1) : query
  )
  let changed = false
  for (const key of params.keys()) {
    const current = params.get(key) ?? ''
    if (SENSITIVE_KEY.test(key)) {
      params.set(key, FILTERED)
      changed = true
      continue
    }
    const redacted = redactString(current, secrets)
    if (redacted !== current) {
      params.set(key, redacted)
      changed = true
    }
  }
  return changed ? params.toString() : redactString(query, secrets)
}

function redactHashFragment(hash: string, secrets: readonly string[]): string {
  if (!hash || hash === '#') return hash
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash
  const queryAt = fragment.indexOf('?')
  if (queryAt >= 0) {
    const path = fragment.slice(0, queryAt)
    const query = fragment.slice(queryAt + 1)
    return `#${path}?${redactQueryString(query, secrets)}`
  }
  if (fragment.includes('=')) return `#${redactQueryString(fragment, secrets)}`
  return `#${redactString(fragment, secrets)}`
}

export function scrubValue(
  value: unknown,
  secrets: readonly string[] = [],
  seen = new WeakSet<object>()
): unknown {
  if (typeof value === 'string') return redactString(value, secrets)
  if (typeof value !== 'object' || value === null) return value
  if (seen.has(value)) return FILTERED
  seen.add(value)
  if (Array.isArray(value))
    return value.map((entry) => scrubValue(entry, secrets, seen))
  if (!isPlainObject(value)) return value
  const next: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    next[key] = SENSITIVE_KEY.test(key)
      ? FILTERED
      : scrubValue(entry, secrets, seen)
  }
  return next
}

function scrubHeaders(
  headers: HeaderMap,
  secrets: readonly string[]
): HeaderMap {
  const next: HeaderMap = {}
  for (const [key, value] of Object.entries(headers)) {
    next[key] =
      SENSITIVE_HEADERS.has(key.toLowerCase()) || SENSITIVE_KEY.test(key)
        ? FILTERED
        : typeof value === 'string'
          ? redactString(value, secrets)
          : scrubValue(value, secrets)
  }
  return next
}

function scrubCookies(cookies: unknown): unknown {
  if (typeof cookies === 'string') return FILTERED
  if (!isPlainObject(cookies)) return cookies ? FILTERED : cookies
  const next: Record<string, unknown> = {}
  for (const key of Object.keys(cookies)) next[key] = FILTERED
  return next
}

function scrubQuery(query: unknown, secrets: readonly string[]): unknown {
  if (typeof query === 'string') return redactQueryString(query, secrets)
  if (Array.isArray(query)) {
    return query.map((pair) => {
      if (!Array.isArray(pair) || pair.length < 2)
        return scrubValue(pair, secrets)
      const key = String(pair[0])
      const value = pair[1]
      return [
        key,
        SENSITIVE_KEY.test(key) ? FILTERED : scrubValue(value, secrets),
      ]
    })
  }
  if (isPlainObject(query)) {
    const next: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(query)) {
      next[key] = SENSITIVE_KEY.test(key)
        ? FILTERED
        : scrubValue(value, secrets)
    }
    return next
  }
  return query
}

function scrubStacktrace(stacktrace: unknown, secrets: readonly string[]): unknown {
  if (!isPlainObject(stacktrace) || !Array.isArray(stacktrace.frames)) return stacktrace
  return {
    ...stacktrace,
    frames: stacktrace.frames.map((frame) => {
      if (!isPlainObject(frame) || !('vars' in frame)) return frame
      return { ...frame, vars: scrubValue(frame.vars, secrets) }
    }),
  }
}

function scrubRequest(
  request: Record<string, unknown>,
  secrets: readonly string[]
): Record<string, unknown> {
  const next = { ...request }
  if (typeof next.url === 'string') next.url = redactString(next.url, secrets)
  if (next.headers && isPlainObject(next.headers))
    next.headers = scrubHeaders(next.headers, secrets)
  if ('cookies' in next) next.cookies = scrubCookies(next.cookies)
  if ('query_string' in next)
    next.query_string = scrubQuery(next.query_string, secrets)
  if ('data' in next) next.data = scrubValue(next.data, secrets)
  return next
}

export function scrubEvent<T>(event: T, secrets: readonly string[] = []): T {
  if (!isPlainObject(event)) return event
  const next: Record<string, unknown> = { ...event }
  if (typeof next.message === 'string')
    next.message = redactString(next.message, secrets)
  if (isPlainObject(next.exception) && Array.isArray(next.exception.values)) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((entry) => {
        if (!isPlainObject(entry)) return entry
        return {
          ...entry,
          value:
            typeof entry.value === 'string'
              ? redactString(entry.value, secrets)
              : entry.value,
          ...('stacktrace' in entry
            ? { stacktrace: scrubStacktrace(entry.stacktrace, secrets) }
            : {}),
        }
      }),
    }
  }
  if (isPlainObject(next.request))
    next.request = scrubRequest(next.request, secrets)
  if ('extra' in next) next.extra = scrubValue(next.extra, secrets)
  if ('contexts' in next) next.contexts = scrubValue(next.contexts, secrets)
  if ('tags' in next) next.tags = scrubValue(next.tags, secrets)
  if ('user' in next) next.user = scrubValue(next.user, secrets)
  if (Array.isArray(next.breadcrumbs)) {
    next.breadcrumbs = next.breadcrumbs.map((crumb) =>
      scrubBreadcrumb(crumb, secrets)
    )
  }
  return next as T
}

export function scrubBreadcrumb<T>(
  breadcrumb: T,
  secrets: readonly string[] = []
): T {
  if (!isPlainObject(breadcrumb)) return breadcrumb
  const next: Record<string, unknown> = { ...breadcrumb }
  if (typeof next.message === 'string')
    next.message = redactString(next.message, secrets)
  if ('data' in next) next.data = scrubValue(next.data, secrets)
  return next as T
}

export function beforeSend<T>(event: T, secrets: readonly string[] = []): T {
  return scrubEvent(event, secrets)
}

export function beforeSendTransaction<T>(
  event: T,
  secrets: readonly string[] = []
): T {
  return scrubEvent(event, secrets)
}

export function beforeBreadcrumb<T>(
  breadcrumb: T,
  secrets: readonly string[] = []
): T {
  return scrubBreadcrumb(breadcrumb, secrets)
}

export function sanitizedPath(url: string): string {
  try {
    return new URL(url).pathname
  } catch {
    return redactString(url.split('?')[0] ?? url)
  }
}
