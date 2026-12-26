import { beforeEach, describe, expect, it } from 'vitest'
import { siteDocument } from './fixtures/siteDocument'
import {
  SITE_CONFIG_CACHE_KEY,
  readSiteConfigCache,
} from '../siteConfigCache'

const validSocial = siteDocument.socials[0]

function storeCache(payload: unknown) {
  localStorage.setItem(SITE_CONFIG_CACHE_KEY, JSON.stringify(payload))
}

function validPayload(document: unknown = siteDocument, etag: unknown = '"site"') {
  return { schema: 1, etag, document }
}

beforeEach(() => {
  localStorage.clear()
})

describe('readSiteConfigCache', () => {
  it('returns a validated document', () => {
    storeCache(validPayload())
    expect(readSiteConfigCache()?.document.socials.map((link) => link.id)).toEqual(
      siteDocument.socials.map((link) => link.id)
    )
  })

  it('returns null for a wrong or missing schema version', () => {
    storeCache({ ...validPayload(), schema: 999 })
    expect(readSiteConfigCache()).toBeNull()

    storeCache({ etag: '"site"', document: siteDocument })
    expect(readSiteConfigCache()).toBeNull()
  })

  it('returns null for an invalid profile avatar', () => {
    storeCache(
      validPayload({
        ...siteDocument,
        profile: { avatar: 12 },
      })
    )
    expect(readSiteConfigCache()).toBeNull()

    storeCache(
      validPayload({
        ...siteDocument,
        profile: { avatar: 'javascript:alert(1)' },
      })
    )
    expect(readSiteConfigCache()).toBeNull()

    storeCache(
      validPayload({
        ...siteDocument,
        profile: { avatar: '/not-in-manifest.jpg' },
      })
    )
    expect(readSiteConfigCache()).toBeNull()
  })

  it('returns null for invalid socials entries', () => {
    const cases: unknown[] = [
      [{ ...validSocial, id: 1 }],
      [{ ...validSocial, label: null }],
      [{ ...validSocial, url: 5 }],
      [{ id: 'github', label: 'GitHub' }],
      [{ ...validSocial, url: 'javascript:alert(1)' }],
      [null],
      [validSocial, { ...validSocial, id: 'bad', url: 'javascript:alert(1)' }],
    ]

    for (const socials of cases) {
      storeCache(validPayload({ ...siteDocument, socials }))
      expect(readSiteConfigCache()).toBeNull()
    }
  })

  it('returns null for an invalid etag type', () => {
    storeCache(validPayload(siteDocument, 12))
    expect(readSiteConfigCache()).toBeNull()

    storeCache(validPayload(siteDocument, { tag: 'site' }))
    expect(readSiteConfigCache()).toBeNull()
  })
})
