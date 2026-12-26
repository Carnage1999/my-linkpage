import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, vi } from 'vitest'
import seedFile from '../../public/siteConfig.json'
import { invalidateSiteConfig, restoreSiteConfig } from '../hooks/useSiteConfig'
import { writeSiteConfigCache } from '../siteConfigCache'

const seed = seedFile as {
  socials: Array<{ id: string; label: string; url: string; iconSlug: string; iconPath: string }>
}

const TEST_SITE_CONFIG = {
  ...seedFile,
  socials: seed.socials,
}

// jsdom doesn't provide localStorage without a valid --localstorage-file
function ensureLocalStorage() {
  try {
    window.localStorage.setItem('__test__', '1')
    window.localStorage.removeItem('__test__')
  } catch {
    const store = new Map<string, string>()
    const storage: Storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size
      },
    }
    vi.stubGlobal('localStorage', storage)
  }
}

// jsdom doesn't implement window.matchMedia
function ensureMatchMedia() {
  if (typeof window.matchMedia === 'function') return
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }))
  )
}

beforeAll(() => {
  ensureLocalStorage()
  ensureMatchMedia()
})

beforeEach(() => {
  invalidateSiteConfig()
  writeSiteConfigCache(TEST_SITE_CONFIG, '"site-seed"')
  restoreSiteConfig()
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (String(url).startsWith('/api/site-config')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => '"site-seed"' },
          json: () => Promise.resolve(TEST_SITE_CONFIG),
        })
      }
      return Promise.resolve({ ok: false, status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.lang = 'en'
  vi.clearAllMocks()
})
