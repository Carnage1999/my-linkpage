import { Switch } from '@headlessui/react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { SEO } from './components/SEO'
import {
  CheckIcon,
  CopyIcon,
  ExternalIcon,
  HeartIcon,
  MoonIcon,
  SunIcon,
} from './home/icons'
import { LanguageMenu } from './home/LanguageMenu'
import { formatHandle } from './home/formatHandle'
import { profileCountText } from './home/profileCount'
import { useAnalytics } from './hooks/useAnalytics'
import { retrySiteConfig, useSiteConfig } from './hooks/useSiteConfig'
import {
  recordLinkClick,
  recordPageview,
  useStatsEnabled,
} from './hooks/useStats'
import { homepageText, type PublicKey } from './i18n/homepage'
import {
  detectHomepageLanguage,
  setUiLanguage,
  useUiLanguage,
} from './i18n/language'
import { safeAvatarUrl } from './lib/safeAvatarUrl'
import { safeLinkUrl } from './lib/safeUrl'
import { SocialIcon } from './SocialIcon'

type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'theme'
const COPY_FEEDBACK_MS = 1800

function keepCurrent(
  selector: string,
  attribute: string | null,
  expected: string
) {
  const nodes = [...document.querySelectorAll(selector)]
  const valueOf = (node: Element) =>
    attribute ? node.getAttribute(attribute) : node.textContent
  const keeper =
    nodes.findLast((node) => valueOf(node) === expected) ?? nodes.at(-1)
  for (const node of nodes) {
    if (node !== keeper) node.remove()
  }
}

function getSystemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function getStoredTheme(): ThemeMode | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY)
    if (savedTheme === 'dark') {
      return 'dark'
    }

    if (savedTheme === 'light') {
      return 'light'
    }
  } catch {
    return null
  }

  return null
}

function getInitialTheme(): boolean {
  const storedTheme = getStoredTheme()

  if (storedTheme) {
    return storedTheme === 'dark'
  }

  if (typeof window === 'undefined') {
    return false
  }

  return getSystemPrefersDark()
}

function BuiltWith({ text }: { text: string }) {
  const parts = text.split('♥')
  if (parts.length === 1) {
    return (
      <>
        {text} <HeartIcon />
      </>
    )
  }

  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part}
          {index < parts.length - 1 ? <HeartIcon /> : null}
        </Fragment>
      ))}
    </>
  )
}

export default function App() {
  const {
    loading,
    error,
    site,
    profile,
    scripts,
    socials,
    ogImagePath,
    i18n: homepageI18n,
  } = useSiteConfig()
  const [uiLanguage] = useUiLanguage()
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copyNotice, setCopyNotice] = useState('')
  const [isDark, setIsDark] = useState<boolean>(getInitialTheme)
  const copyTimeoutRef = useRef<number | null>(null)
  const { trackLinkClick } = useAnalytics(scripts)
  const statsEnabled = useStatsEnabled()
  const languages = homepageI18n.languages
  const enabledCodes = languages.map((language) => language.code).join(',')
  const detect = homepageI18n.detect
  const fallback = homepageI18n.fallback
  useEffect(() => {
    setUiLanguage(
      detectHomepageLanguage({
        languages: enabledCodes
          .split(',')
          .filter(Boolean)
          .map((code) => ({ code, label: code, shortLabel: code })),
        fallback,
        detect,
        texts: {},
      })
    )
  }, [enabledCodes, fallback, detect])
  const activeLanguage = languages.find(
    (language) => language.code === uiLanguage
  ) ??
    languages.find((language) => language.code === homepageI18n.fallback) ??
    languages[0] ?? {
      code: homepageI18n.fallback,
      label: homepageI18n.fallback,
      shortLabel: homepageI18n.fallback,
    }
  const t = (key: PublicKey) =>
    homepageText(homepageI18n, activeLanguage.code, key)
  const listStatus =
    error && socials.length === 0
      ? 'error'
      : loading && socials.length === 0
        ? 'loading'
        : socials.length === 0
          ? 'empty'
          : 'ready'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)

    return undefined
  }, [isDark])

  useEffect(() => {
    if (statsEnabled) recordPageview()
  }, [statsEnabled])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    if (getStoredTheme()) {
      return undefined
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDark(event.matches)
    }

    mediaQuery.addEventListener('change', handleChange)

    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [])

  const changeTheme = (nextIsDark: boolean) => {
    setIsDark(nextIsDark)

    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextIsDark ? 'dark' : 'light')
    } catch {
      return undefined
    }

    return undefined
  }

  useEffect(() => {
    try {
      const pageTitle = homepageText(
        homepageI18n,
        activeLanguage.code,
        'pageTitle'
      )
      const description = homepageText(
        homepageI18n,
        activeLanguage.code,
        'intro'
      )
      document.documentElement.lang = activeLanguage.code
      document.title = pageTitle
      // index.html ships static tags for crawlers. React 19 hoists its own
      // beside those, so keep one current tag for every language.
      keepCurrent('title', null, pageTitle)
      keepCurrent('meta[name="description"]', 'content', description)
      keepCurrent(
        'meta[property="og:locale"]',
        'content',
        activeLanguage.code.replaceAll('-', '_')
      )
    } catch {
      return undefined
    }

    return undefined
  }, [activeLanguage.code, homepageI18n])

  useEffect(
    () => () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current)
      }
    },
    []
  )

  const changeLanguage = (languageCode: string) => {
    setUiLanguage(languageCode)
  }

  async function copyLink(url: string, id: string, label: string) {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = url
        textArea.style.position = 'fixed'
        textArea.style.left = '-9999px'
        document.body.appendChild(textArea)
        textArea.select()
        document.execCommand('copy')
        document.body.removeChild(textArea)
      }

      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current)
      }

      const message = `${String(t('copied'))} ${label}`
      flushSync(() => setCopyNotice(''))
      setCopiedId(id)
      setCopyNotice(message)
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopiedId(null)
        setCopyNotice('')
      }, COPY_FEEDBACK_MS)
    } catch {
      window.prompt(String(t('copy')), url)
    }
  }

  const domain =
    site.domain || (typeof window === 'undefined' ? '' : window.location.host)

  return (
    <>
      <SEO
        site={site}
        socials={socials}
        ogImagePath={ogImagePath}
        languages={languages.map((language) => language.code)}
      />
      <div className="page">
        <a href="#social-links" className="skip-link">
          {String(t('skipToContent'))}
        </a>
        <main className="shell" aria-labelledby="profile-title">
          <div className="utility">
            <p className="domain-mark">{domain}</p>
            <div className="utility-actions">
              <LanguageMenu
                languages={languages}
                value={activeLanguage.code}
                label={String(t('language'))}
                onChange={changeLanguage}
              />
              <Switch
                checked={isDark}
                onChange={changeTheme}
                className="theme-button press"
              >
                <span className="sr-only">{String(t('theme'))}</span>
                {isDark ? <MoonIcon /> : <SunIcon />}
              </Switch>
            </div>
          </div>

          <header className="profile">
            <img
              src={safeAvatarUrl(profile.avatar)}
              alt={String(t('avatarAlt'))}
              width={72}
              height={72}
              loading="eager"
              fetchPriority="high"
              className="avatar"
            />
            <div className="profile-text">
              <h1 className="profile-title" id="profile-title">
                {String(t('title'))}
              </h1>
              <p className="bio">{String(t('intro'))}</p>
            </div>
          </header>

          <section className="links-section" aria-labelledby="links-heading">
            <div className="section-head">
              <h2 className="section-title" id="links-heading">
                {String(t('subtitle'))}
              </h2>
              <p className="count">
                {profileCountText(
                  homepageI18n,
                  activeLanguage.code,
                  socials.length
                )}
              </p>
            </div>

            <ul
              className="link-list"
              id="social-links"
              aria-label={String(t('subtitle'))}
              data-state={listStatus}
              aria-busy={listStatus === 'loading'}
            >
              {listStatus === 'loading' ? (
                <>
                  <li className="sr-only">{String(t('loadingLinks'))}</li>
                  {[0, 1, 2].map((row) => (
                    <li className="skeleton-row" key={row}>
                      <span className="skeleton-icon" />
                      <span className="skeleton-copy">
                        <span className="skeleton-line skeleton-line-title" />
                        <span className="skeleton-line skeleton-line-handle" />
                      </span>
                    </li>
                  ))}
                </>
              ) : null}

              {listStatus === 'error' ? (
                <li className="link-state">
                  <p role="alert">{String(t('loadError'))}</p>
                  <button
                    type="button"
                    className="reload-button press"
                    onClick={() => retrySiteConfig()}
                  >
                    {String(t('reload'))}
                  </button>
                </li>
              ) : null}

              {listStatus === 'empty' ? (
                <li className="link-state">
                  <p>{String(t('emptyLinks'))}</p>
                </li>
              ) : null}

              {listStatus === 'ready'
                ? socials.map((social) => {
                    const href = safeLinkUrl(social.url)
                    const copied = copiedId === social.id
                    return (
                      <li key={social.id} className="link-row">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="link-main"
                            onClick={() => {
                              trackLinkClick(social.id, social.label, href)
                              if (statsEnabled) recordLinkClick(social.id)
                            }}
                          >
                            <span className="link-icon">
                              <SocialIcon
                                path={social.iconPath}
                                className="link-glyph"
                              />
                            </span>
                            <span className="link-copy">
                              <span className="link-label">{social.label}</span>
                              <span className="link-handle">
                                {formatHandle(href)}
                              </span>
                              <span className="sr-only">
                                ({String(t('opensInNewTab'))})
                              </span>
                            </span>
                          </a>
                        ) : (
                          <span className="link-main">
                            <span className="link-icon">
                              <SocialIcon
                                path={social.iconPath}
                                className="link-glyph"
                              />
                            </span>
                            <span className="link-copy">
                              <span className="link-label">{social.label}</span>
                            </span>
                          </span>
                        )}
                        <div className="link-actions">
                          <button
                            type="button"
                            className="copy-button press"
                            data-copied={copied ? 'true' : 'false'}
                            onClick={() => {
                              if (href)
                                void copyLink(href, social.id, social.label)
                            }}
                            disabled={!href}
                            aria-label={`${copied ? String(t('copied')) : String(t('copy'))} ${social.label}`}
                          >
                            {copied ? <CheckIcon /> : <CopyIcon />}
                            <span className="copy-label">
                              {copied ? String(t('copied')) : String(t('copy'))}
                            </span>
                          </button>
                          <span className="ext-arrow">
                            <ExternalIcon />
                          </span>
                        </div>
                      </li>
                    )
                  })
                : null}
            </ul>
            <div className="sr-only" aria-live="polite" aria-atomic="true">
              {copyNotice}
            </div>
          </section>

          <footer className="footer">
            <p>
              <span className="built-with" aria-hidden="true">
                <BuiltWith text={String(t('builtWith'))} />
              </span>
              <span className="sr-only">{String(t('builtWithLabel'))}</span>
            </p>
            <p className="author">{site.name}</p>
          </footer>
        </main>
      </div>
    </>
  )
}
