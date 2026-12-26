import { render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { siteDocument } from './fixtures/siteDocument'
import App from '../App'
import { DEFAULT_HOMEPAGE_I18N } from '../i18n/homepage'
import { DEFAULT_SITE } from '../siteConfig'
import {
  invalidateSiteConfig,
  replaceSiteConfig,
  restoreSiteConfig,
  useSiteConfig,
} from '../hooks/useSiteConfig'
import {
  SITE_CONFIG_CACHE_KEY,
  readSiteConfigCache,
  writeSiteConfigCache,
} from '../siteConfigCache'

const seed = siteDocument

const LIVE_IDS = ['github', 'bluesky', 'telegram', 'x', 'line', 'linkedin']
const SEED_LABELS = seed.socials.map((link) => link.label)

function documentWith(ids: readonly string[], version = 31) {
  const byId = new Map(seed.socials.map((link) => [link.id, link]))
  return {
    ...siteDocument,
    version,
    socials: ids.map((id) => {
      const link = byId.get(id)
      if (!link) throw new Error(`missing ${id}`)
      return link
    }),
  }
}

function jsonResponse(body: unknown, etag = '"site-live"') {
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'etag' ? etag : null) },
    json: async () => body,
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('site config hydration', () => {
  it('starts with no link cards while the first live read is pending', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined))
    )
    invalidateSiteConfig()
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.loading).toBe(true)
    expect(result.current.socials).toEqual([])
    render(<App />)
    expect(screen.getByText('Loading links')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^GitHub/ })).not.toBeInTheDocument()
    expect(screen.queryByText(SEED_LABELS.join(' '))).not.toBeInTheDocument()
  })

  it('paints a validated cached order before the network returns', () => {
    writeSiteConfigCache(documentWith(LIVE_IDS), '"site-cached"')
    restoreSiteConfig()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined))
    )
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.loading).toBe(false)
    expect(result.current.socials.map((link) => link.id)).toEqual(LIVE_IDS)
    render(<App />)
    expect(
      [...document.querySelectorAll('#social-links .link-label')].map(
        (node) => node.textContent
      )
    ).toEqual(['GitHub', 'Bluesky', 'Telegram', 'X', 'Line', 'LinkedIn'])
  })

  it('falls back when cached i18n languages or site metadata are malformed', () => {
    localStorage.setItem(
      SITE_CONFIG_CACHE_KEY,
      JSON.stringify({
        schema: 1,
        etag: '"site-bad"',
        document: {
          ...siteDocument,
          site: 'not-an-object',
          i18n: { languages: [null] },
        },
      })
    )
    expect(() => restoreSiteConfig()).not.toThrow()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined))
    )
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.site).toEqual(DEFAULT_SITE)
    expect(result.current.i18n.languages).toEqual(DEFAULT_HOMEPAGE_I18N.languages)
    expect(result.current.socials.map((link) => link.id)).toEqual(
      siteDocument.socials.map((link) => link.id)
    )
  })

  it('falls back when the live document has malformed i18n languages or site metadata', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          ...siteDocument,
          site: ['not-an-object'],
          i18n: { languages: [null, { label: 'English' }] },
        })
      )
    )
    invalidateSiteConfig()
    const { result } = renderHook(() => useSiteConfig())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.site).toEqual(DEFAULT_SITE)
    expect(result.current.i18n.languages).toEqual(DEFAULT_HOMEPAGE_I18N.languages)
    expect(result.current.error).toBeNull()
  })

  it('ignores a corrupt cache and stays pending', () => {
    localStorage.setItem(SITE_CONFIG_CACHE_KEY, '{')
    restoreSiteConfig()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined))
    )
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.socials).toEqual([])
    expect(result.current.loading).toBe(true)
  })

  it('writes the live order into cache after a cold fetch', async () => {
    const live = documentWith(LIVE_IDS, 31)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(live))
    )
    invalidateSiteConfig()
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.socials).toEqual([])
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.socials.map((link) => link.id)).toEqual(LIVE_IDS)
    expect(readSiteConfigCache()?.document.socials.map((link) => link.id)).toEqual(
      LIVE_IDS
    )
  })

  it('shows unavailable with no links when the cold read fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 503, headers: { get: () => null } }))
    )
    invalidateSiteConfig()
    const { result } = renderHook(() => useSiteConfig())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('unavailable')
    expect(result.current.socials).toEqual([])
    expect(result.current.socials.map((link) => link.label)).not.toEqual(SEED_LABELS)
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load links.")
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^GitHub/ })).not.toBeInTheDocument()
  })

  it('shows unavailable with no links when the cold read is offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      })
    )
    invalidateSiteConfig()
    const { result } = renderHook(() => useSiteConfig())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('unavailable')
    expect(result.current.socials).toEqual([])
  })

  it('shows unavailable with no links when the cold read hangs', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined))
    )
    invalidateSiteConfig()
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.socials).toEqual([])
    await vi.advanceTimersByTimeAsync(1999)
    expect(result.current.socials).toEqual([])
    expect(result.current.loading).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBe('unavailable')
    expect(result.current.socials).toEqual([])
  })

  it('recovers from a cold failure when Retry fetches the live document', async () => {
    const live = documentWith(LIVE_IDS, 31)
    const fetchMock = vi.fn(
      async (): Promise<{
        ok: boolean
        status: number
        headers: { get: (name: string) => string | null }
        json: () => Promise<unknown>
      }> => ({
        ok: false,
        status: 503,
        headers: { get: () => null },
        json: async () => ({}),
      })
    )
    vi.stubGlobal('fetch', fetchMock)
    invalidateSiteConfig()
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load links.")
    expect(screen.queryByRole('link', { name: /^GitHub/ })).not.toBeInTheDocument()
    fetchMock.mockImplementation(async () => jsonResponse(live))
    screen.getByRole('button', { name: 'Reload' }).click()
    expect(
      await screen.findByRole('link', { name: /^GitHub/ })
    ).toBeInTheDocument()
    expect(
      [...document.querySelectorAll('#social-links .link-label')].map(
        (node) => node.textContent
      )
    ).toEqual(['GitHub', 'Bluesky', 'Telegram', 'X', 'Line', 'LinkedIn'])
  })

  it('replaces a cached order when /api/site-config returns a newer list', async () => {
    writeSiteConfigCache(documentWith(LIVE_IDS, 31), '"site-31"')
    restoreSiteConfig()
    const newer = documentWith(
      ['x', 'line', 'github', 'linkedin', 'bluesky', 'telegram'],
      32
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(newer, '"site-32"'))
    )
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.socials.map((link) => link.id)).toEqual(LIVE_IDS)
    await waitFor(() =>
      expect(result.current.socials.map((link) => link.id)).toEqual([
        'x',
        'line',
        'github',
        'linkedin',
        'bluesky',
        'telegram',
      ])
    )
    expect(readSiteConfigCache()?.document.version).toBe(32)
  })

  it('updates the cache when /manage replaces the live document', () => {
    replaceSiteConfig(documentWith(['bluesky', 'github', 'x', 'line', 'telegram', 'linkedin'], 40))
    expect(readSiteConfigCache()?.document.socials.map((link) => link.id)).toEqual([
      'bluesky',
      'github',
      'x',
      'line',
      'telegram',
      'linkedin',
    ])
    restoreSiteConfig()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined))
    )
    const { result } = renderHook(() => useSiteConfig())
    expect(result.current.socials[0]?.id).toBe('bluesky')
  })
})
