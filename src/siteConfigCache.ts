import type { ScriptBundle } from './analytics/types'
import type { HomepageI18n } from './i18n/homepage'
import { DEFAULT_AVATAR, safeAvatarUrl } from './lib/safeAvatarUrl'
import { safeLinkUrl } from './lib/safeUrl'
import type { SiteConfig } from './siteConfig'

export const SITE_CONFIG_CACHE_KEY = 'siteConfig'

const CACHE_SCHEMA = 1

export interface CachedSiteDocument extends SiteConfig {
  scripts?: ScriptBundle
  version?: number
  i18n?: HomepageI18n
}

export interface CachedSiteConfig {
  etag: string | null
  document: CachedSiteDocument
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isSocial(value: unknown): boolean {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    typeof value.url === 'string' &&
    safeLinkUrl(value.url) !== null
  )
}

function isCachedAvatar(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const safe = safeAvatarUrl(value)
  return safe !== DEFAULT_AVATAR || value.trim() === DEFAULT_AVATAR
}

function readDocument(value: unknown): CachedSiteDocument | null {
  if (!isRecord(value) || !isRecord(value.profile) || !Array.isArray(value.socials))
    return null
  if (!isCachedAvatar(value.profile.avatar)) return null
  if (!value.socials.every(isSocial)) return null
  return value as unknown as CachedSiteDocument
}

export function readSiteConfigCache(): CachedSiteConfig | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(SITE_CONFIG_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.schema !== CACHE_SCHEMA) return null
    const document = readDocument(parsed.document)
    if (!document) return null
    const etag = parsed.etag
    if (etag !== null && typeof etag !== 'string') return null
    return { etag, document }
  } catch {
    return null
  }
}

export function writeSiteConfigCache(
  document: CachedSiteDocument,
  etag: string | null
): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(
      SITE_CONFIG_CACHE_KEY,
      JSON.stringify({ schema: CACHE_SCHEMA, etag, document })
    )
  } catch {
    return
  }
}

export function clearSiteConfigCache(): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(SITE_CONFIG_CACHE_KEY)
  } catch {
    return
  }
}
