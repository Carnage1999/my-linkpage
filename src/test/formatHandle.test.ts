import { describe, expect, it } from 'vitest'
import { formatHandle } from '../home/formatHandle'
import { DEFAULT_HOMEPAGE_I18N } from '../i18n/homepage'
import { profileCountText } from '../home/profileCount'

describe('formatHandle', () => {
  it('strips the scheme and a trailing slash', () => {
    expect(formatHandle('https://github.com/Carnage1999')).toBe(
      'github.com/Carnage1999'
    )
    expect(formatHandle('http://x.com/wang_hanzhe/')).toBe('x.com/wang_hanzhe')
    expect(formatHandle('https://www.linkedin.com/in/hanzhe-wang/')).toBe(
      'www.linkedin.com/in/hanzhe-wang'
    )
    expect(formatHandle('https://bsky.app/profile/w1999.me')).toBe(
      'bsky.app/profile/w1999.me'
    )
    expect(formatHandle('https://t.me/WHZ1999')).toBe('t.me/WHZ1999')
    expect(formatHandle('https://line.me/ti/p/Oc10OLyIM0')).toBe(
      'line.me/ti/p/Oc10OLyIM0'
    )
  })

  it('keeps a query and drops only the trailing slash on the path', () => {
    expect(formatHandle('https://example.com/a/b/?q=1')).toBe(
      'example.com/a/b?q=1'
    )
  })

  it('leaves non-http links readable', () => {
    expect(formatHandle('mailto:han@example.com')).toBe(
      'mailto:han@example.com'
    )
  })
})

describe('profileCountText', () => {
  it('pluralizes English, Russian, and Traditional Chinese', () => {
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'en', 1)).toBe('1 profile')
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'en', 6)).toBe('6 profiles')
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'ru', 1)).toBe('1 профиль')
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'ru', 2)).toBe('2 профиля')
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'ru', 6)).toBe('6 профилей')
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'zh-TW', 6)).toBe('6 個連結')
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'zh-TW', 0)).toBe('0 個連結')
  })

  it('falls back to English plural rules for an invalid locale', () => {
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'not a locale', 1)).toBe(
      '1 profile'
    )
    expect(profileCountText(DEFAULT_HOMEPAGE_I18N, 'not a locale', 6)).toBe(
      '6 profiles'
    )
  })
})
