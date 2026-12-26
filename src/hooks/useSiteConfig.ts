import { useEffect, useSyncExternalStore } from 'react'
import seedFile from '../../public/siteConfig.json'
import { EMPTY_SCRIPTS, type ScriptBundle } from '../analytics/types'
import { DEFAULT_HOMEPAGE_I18N, type HomepageI18n } from '../i18n/homepage'
import { safeAvatarUrl } from '../lib/safeAvatarUrl'
import {
  safeLinkUrl,
  safeScriptUrl,
  safeSvgPath,
  safeToken,
} from '../lib/safeUrl'
import {
  clearSiteConfigCache,
  readSiteConfigCache,
  writeSiteConfigCache,
  type CachedSiteDocument,
} from '../siteConfigCache'
import { subscribeSiteSaved } from '../siteSync'
import type {
  AnalyticsConfig,
  SiteConfig,
  SiteMetadata,
  SocialLinkEntry,
} from '../siteConfig'
import { DEFAULT_PROFILE, DEFAULT_SITE } from '../siteConfig'

export interface SiteConfigState {
  loading: boolean
  error: string | null
  site: SiteMetadata
  profile: { readonly avatar: string }
  socials: readonly SocialLinkEntry[]
  ogImagePath: string
  scripts: ScriptBundle
  version: number
  etag: string | null
  i18n: HomepageI18n
}

const DEFAULT_OG_PATH = '/api/og'
const FALLBACK_MS = 2000

function normalizeSocials(raw: readonly SocialLinkEntry[]): SocialLinkEntry[] {
  return raw.map((entry) => {
    const iconPath = safeSvgPath(entry.iconPath)
    return { ...entry, ...(iconPath ? { iconPath } : { iconPath: undefined }) }
  })
}

function scriptFrom(
  value: string | undefined,
  fallback: string
): string | null {
  return safeScriptUrl(value && value.trim() ? value : fallback)
}

function scriptsFromAnalytics(
  analytics: AnalyticsConfig | null | undefined
): ScriptBundle {
  if (analytics?.provider === 'umami' && analytics.umamiWebsiteId) {
    const websiteId = safeToken(analytics.umamiWebsiteId)
    const src = scriptFrom(
      analytics.umamiHost
        ? `${analytics.umamiHost.replace(/\/$/, '')}/script.js`
        : undefined,
      'https://cloud.umami.is/script.js'
    )
    if (websiteId && src) return { ...EMPTY_SCRIPTS, umami: { websiteId, src } }
  }
  return EMPTY_SCRIPTS
}

function sanitizeScripts(bundle: ScriptBundle): ScriptBundle {
  const umamiSrc = bundle.umami ? safeScriptUrl(bundle.umami.src) : null
  const umamiId = bundle.umami ? safeToken(bundle.umami.websiteId) : null
  const goat = bundle.goatcounter
    ? safeScriptUrl(bundle.goatcounter.endpoint)
    : null
  const cloudflare = bundle.cloudflare
    ? safeToken(bundle.cloudflare.token)
    : null
  return {
    umami: umamiSrc && umamiId ? { websiteId: umamiId, src: umamiSrc } : null,
    goatcounter: goat ? { endpoint: goat } : null,
    cloudflare: cloudflare ? { token: cloudflare } : null,
  }
}

function readI18n(value: unknown): HomepageI18n {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return structuredClone(DEFAULT_HOMEPAGE_I18N)
  const body = value as Partial<HomepageI18n>
  if (!Array.isArray(body.languages) || body.languages.length === 0)
    return structuredClone(DEFAULT_HOMEPAGE_I18N)
  return {
    languages: body.languages,
    fallback:
      typeof body.fallback === 'string'
        ? body.fallback
        : body.languages[0].code,
    detect: body.detect !== false,
    texts: body.texts ?? {},
  }
}

function fromConfig(
  data: SiteConfig & {
    scripts?: ScriptBundle
    version?: number
    i18n?: HomepageI18n
  },
  fallbackScripts: ScriptBundle,
  etag: string | null
): SiteConfigState {
  return {
    loading: false,
    error: null,
    site: { ...DEFAULT_SITE, ...data.site },
    profile: {
      avatar: safeAvatarUrl(data.profile?.avatar || DEFAULT_PROFILE.avatar),
    },
    socials: normalizeSocials(data.socials ?? []).flatMap((entry) => {
      const url = safeLinkUrl(entry.url)
      return url ? [{ ...entry, url }] : []
    }),
    ogImagePath: data.ogImagePath ?? DEFAULT_OG_PATH,
    scripts: sanitizeScripts(data.scripts ?? fallbackScripts),
    version: data.version ?? 0,
    etag,
    i18n: readI18n(data.i18n),
  }
}

const seedScripts = scriptsFromAnalytics((seedFile as SiteConfig).analytics)
const seedDocument = seedFile as CachedSiteDocument

function pendingState(): SiteConfigState {
  return {
    ...fromConfig(seedDocument, seedScripts, null),
    socials: [],
    version: 0,
    etag: null,
    loading: true,
  }
}

function bootState(): { state: SiteConfigState; accepted: boolean } {
  const cached = readSiteConfigCache()
  if (!cached) return { state: pendingState(), accepted: false }
  return {
    state: fromConfig(cached.document, seedScripts, cached.etag),
    accepted: true,
  }
}

const booted = bootState()
let current: SiteConfigState = booted.state
let accepted = booted.accepted
const listeners = new Set<() => void>()
let refresh: (signal?: AbortSignal) => Promise<void> = async () => undefined
let fallbackTimer: number | null = null

function publish(next: SiteConfigState) {
  current = next
  for (const listener of listeners) listener()
}

function clearFallbackTimer() {
  if (fallbackTimer === null) return
  window.clearTimeout(fallbackTimer)
  fallbackTimer = null
}

function accept(
  data: CachedSiteDocument,
  fallbackScripts: ScriptBundle,
  etag: string | null
) {
  accepted = true
  clearFallbackTimer()
  writeSiteConfigCache(data, etag)
  publish(fromConfig(data, fallbackScripts, etag))
}

function applySeedFallback() {
  if (accepted) return
  accepted = true
  clearFallbackTimer()
  publish(fromConfig(seedDocument, seedScripts, null))
}

function scheduleFallback() {
  if (accepted || fallbackTimer !== null) return
  fallbackTimer = window.setTimeout(() => {
    fallbackTimer = null
    if (!accepted && current.socials.length === 0) applySeedFallback()
  }, FALLBACK_MS)
}

function failPendingRead() {
  if (!accepted) {
    applySeedFallback()
    return
  }
  if (current.socials.length === 0)
    publish({ ...current, loading: false, error: 'unavailable' })
}

/** Reset memory and cache so the next boot starts from a cold pending read. */
export function invalidateSiteConfig(): void {
  accepted = false
  clearFallbackTimer()
  clearSiteConfigCache()
  publish(pendingState())
}

/** Re-read localStorage after a test writes a cached document. */
export function restoreSiteConfig(): void {
  accepted = false
  clearFallbackTimer()
  const next = bootState()
  accepted = next.accepted
  publish(next.state)
}

export function replaceSiteConfig(
  data: SiteConfig & {
    scripts?: ScriptBundle
    version?: number
    i18n?: HomepageI18n
  }
): void {
  const document: CachedSiteDocument = {
    ...data,
    scripts: data.scripts ?? current.scripts,
  }
  accept(document, current.scripts, current.etag)
}

async function revalidate(signal?: AbortSignal, bust = false) {
  if (!accepted) scheduleFallback()
  try {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (!bust && current.etag) headers['If-None-Match'] = current.etag
    // A purge drops the CDN entry, so the bare path is the next read.
    // When the purge did not run, `fresh` is a different URL the origin
    // answers with no-store, so the five-minute CDN copy is not reused.
    const path = bust
      ? `/api/site-config?fresh=${Date.now()}`
      : '/api/site-config'
    const response = await fetch(path, {
      headers,
      cache: bust ? 'reload' : 'no-cache',
      signal,
    })
    if (signal?.aborted) return
    if (response.status === 304) {
      accepted = true
      clearFallbackTimer()
      return
    }
    if (!response.ok) {
      // A failed refresh keeps the last good list. Seed fallback is only
      // for a cold read that never received a live document.
      failPendingRead()
      return
    }
    const data = (await response.json()) as CachedSiteDocument
    const incoming = data.version ?? 0
    if (current.version > 0 && incoming < current.version) return
    accept(data, seedScripts, response.headers.get('etag'))
  } catch {
    if (!signal?.aborted) failPendingRead()
  } finally {
    if (current.loading && accepted) publish({ ...current, loading: false })
  }
}

/** Try the public config again. An empty page shows the static skeleton while it waits. */
export function retrySiteConfig(): void {
  publish({
    ...current,
    error: null,
    loading: current.socials.length === 0 ? true : current.loading,
  })
  void revalidate()
}

refresh = revalidate

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSiteConfig(): SiteConfigState {
  const state = useSyncExternalStore(
    subscribe,
    () => current,
    () => current
  )

  useEffect(() => {
    const controller = new AbortController()
    void revalidate(controller.signal).catch(() => undefined)

    const onFocus = () => {
      if (!controller.signal.aborted)
        void revalidate(controller.signal).catch(() => undefined)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') onFocus()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    const unsubscribe = subscribeSiteSaved((message) => {
      if (controller.signal.aborted) return
      void revalidate(controller.signal, message.bust === true).catch(
        () => undefined
      )
    })

    return () => {
      controller.abort()
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
      unsubscribe()
    }
  }, [])

  return state
}

export { refresh as refreshSiteConfig }
