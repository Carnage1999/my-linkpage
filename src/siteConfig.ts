/**
 * Site-wide configuration types and generic defaults.
 *
 * The homepage reads /api/site-config, or a validated localStorage copy of that
 * response. An empty Redis document bootstraps from BLANK_SITE_DOCUMENT.
 * Edit the live site at /manage.
 */

// ─── Analytics (privacy-friendly) ────────────────────────

export interface AnalyticsConfig {
  /** Seed-file fallback only. Live scripts are chosen on /manage. */
  readonly provider: 'umami'
  /** Umami: the website-id shown in Umami dashboard */
  readonly umamiWebsiteId?: string
  /** Umami: self-hosted URL (omit for cloud.umami.is) */
  readonly umamiHost?: string
}

// ─── Social links ────────────────────────────────────────

export interface SocialLinkEntry {
  /** Stable id for click stats. Renaming it starts a new series. */
  readonly id: string
  /** Display label shown in the UI */
  readonly label: string
  /** Full URL to your profile */
  readonly url: string
  /**
   * simple-icons slug such as "github", or "linkedin" for the custom mark.
   * Present together with iconPath. This is not the link id.
   */
  readonly iconSlug?: string
  /** SVG path from the installed simple-icons package, or the custom LinkedIn mark. */
  readonly iconPath?: string
}

// ─── Site metadata ───────────────────────────────────────

export interface SiteMetadata {
  readonly name: string
  readonly domain: string
  readonly twitterHandle?: string
}

// ─── Top-level config shape ───────────────────────────────

export interface SiteConfig {
  readonly site?: SiteMetadata
  readonly profile: { readonly avatar: string }
  readonly analytics?: AnalyticsConfig | null
  readonly socials: readonly SocialLinkEntry[]
  /** Path or URL for the Open Graph image. Defaults to "/api/og". */
  readonly ogImagePath?: string
}

// ─── Generic defaults (cold load chrome, and an empty Redis document) ─

export const DEFAULT_SITE: SiteMetadata = {
  name: 'Link Page',
  domain: '',
} as const

export const DEFAULT_PROFILE = { avatar: '/avatar.jpg' } as const

export const DEFAULT_SOCIALS: readonly SocialLinkEntry[] = []

/** Empty Redis bootstrap. No personal links, handles, or stored order. */
export const BLANK_SITE_DOCUMENT = {
  site: { name: 'Link Page', domain: 'example.com' },
  profile: DEFAULT_PROFILE,
  socials: DEFAULT_SOCIALS,
} as const
