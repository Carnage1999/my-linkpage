import { useState } from 'react'
import { homepageText, PERSONAL_KEYS, PUBLIC_KEYS, seedTextsFor, type PublicKey } from '../../../i18n/homepage'
import type { ManageKey } from '../../../manage/copy'
import { useManageCopy } from '../../../manage/useManageCopy'
import { fieldClass, type SiteDraft } from '../useSiteDraft'

const LABELS = {
  pageTitle: 'manageKeyPageTitle',
  title: 'manageKeyTitle',
  subtitle: 'manageKeySubtitle',
  aboutMe: 'manageKeyAboutMe',
  intro: 'manageKeyIntro',
  avatarAlt: 'manageKeyAvatarAlt',
  builtWith: 'manageKeyBuiltWith',
  builtWithLabel: 'manageKeyBuiltWithLabel',
  visit: 'manageKeyVisit',
  copy: 'manageKeyCopy',
  copied: 'manageKeyCopied',
  language: 'manageKeyLanguage',
  theme: 'manageKeyTheme',
  lightMode: 'manageKeyLightMode',
  darkMode: 'manageKeyDarkMode',
  skipToContent: 'manageKeySkip',
  opensInNewTab: 'manageKeyNewTab',
  profilesOne: 'manageKeyProfilesOne',
  profilesFew: 'manageKeyProfilesFew',
  profilesMany: 'manageKeyProfilesMany',
  profilesOther: 'manageKeyProfilesOther',
  loadingLinks: 'manageKeyLoading',
  loadError: 'manageKeyLoadError',
  reload: 'manageKeyReload',
  emptyLinks: 'manageKeyEmpty',
} as const satisfies Record<PublicKey, ManageKey>

const GROUPS = [
  { title: 'manageLangPersonal' as const, keys: PERSONAL_KEYS },
  { title: 'manageLangChrome' as const, keys: PUBLIC_KEYS.filter((key) => !PERSONAL_KEYS.includes(key)) },
]

export function LanguagesTab({ draft }: { draft: SiteDraft }) {
  const { t } = useManageCopy()
  const [selected, setSelected] = useState(draft.i18n.fallback)
  const [query, setQuery] = useState('')
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [shortLabel, setShortLabel] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const active = draft.i18n.languages.some((language) => language.code === selected) ? selected : draft.i18n.fallback
  const needle = query.trim().toLowerCase()

  return (
    <section>
      <div className="manage-section-head">
        <div>
          <h2 className="manage-heading">{t('manageTabLanguages')}</h2>
          <p className="manage-subhead">{t('manageLangLead')}</p>
          <p className="manage-subhead">{t('manageLangRtl')}</p>
        </div>
      </div>

      <label className="manage-check">
        <input
          type="checkbox"
          checked={draft.i18n.detect}
          onChange={(event) => draft.setDetect(event.target.checked)}
        />
        <span>
          {t('manageLangDetect')}
          <span className="manage-hint">{t('manageLangDetectHint')}</span>
        </span>
      </label>

      <ul className="manage-lang-list manage-block">
        {draft.i18n.languages.map((language, index) => (
          <li key={language.code} className="manage-lang-item">
            <button
              type="button"
              className="manage-lang-pick"
              aria-pressed={active === language.code}
              onClick={() => setSelected(language.code)}
            >
              {language.shortLabel} · {language.label}
            </button>
            <label className="manage-avatar-choice">
              <input
                type="radio"
                name="homepage-fallback"
                checked={draft.i18n.fallback === language.code}
                onChange={() => draft.setFallback(language.code)}
              />
              {t('manageLangFallback')}
            </label>
            <button
              type="button"
              className="manage-btn"
              disabled={index === 0}
              onClick={() => draft.moveLanguage(index, -1)}
            >
              {t('manageLangUp')}
            </button>
            <button
              type="button"
              className="manage-btn"
              disabled={index === draft.i18n.languages.length - 1}
              onClick={() => draft.moveLanguage(index, 1)}
            >
              {t('manageLangDown')}
            </button>
            <button type="button" className="manage-btn" onClick={() => draft.removeLanguage(language.code)}>
              {t('manageLangRemove')}
            </button>
          </li>
        ))}
      </ul>

      <form
        className="manage-form-grid manage-block"
        onSubmit={(event) => {
          event.preventDefault()
          const result = draft.addLanguage(code, label, shortLabel)
          if (!result.ok) {
            setAddError(t(result.error === 'duplicate' ? 'manageLangDuplicate' : 'manageLangInvalid'))
            return
          }
          setAddError(null)
          setSelected(result.code)
          setCode('')
          setLabel('')
          setShortLabel('')
        }}
      >
        <input className={fieldClass} value={code} placeholder={t('manageLangCode')} aria-label={t('manageLangCode')} onChange={(event) => setCode(event.target.value)} />
        <input className={fieldClass} value={label} placeholder={t('manageLangName')} aria-label={t('manageLangName')} onChange={(event) => setLabel(event.target.value)} />
        <input className={fieldClass} value={shortLabel} placeholder={t('manageLangShort')} aria-label={t('manageLangShort')} onChange={(event) => setShortLabel(event.target.value)} />
        <button type="submit" className="manage-btn-primary">
          {t('manageLangAdd')}
        </button>
      </form>
      {addError ? <p className="manage-danger">{addError}</p> : null}

      <div className="manage-block">
        <p className="manage-note">{t('manageLangFallbackHint')}</p>
        <input className={fieldClass} value={query} placeholder={t('manageLangSearch')} aria-label={t('manageLangSearch')} onChange={(event) => setQuery(event.target.value)} />
        {GROUPS.map((group) => {
          const keys = group.keys.filter((key) => {
            if (!needle) return true
            const stored = draft.i18n.texts[active]?.[key]?.trim()
            const shown = stored || homepageText(draft.i18n, active, key)
            return key.includes(needle) || t(LABELS[key]).toLowerCase().includes(needle) || shown.toLowerCase().includes(needle)
          })
          if (keys.length === 0) return null
          return (
            <div key={group.title} className="manage-block">
              <h3 className="manage-group-title">{t(group.title)}</h3>
              {keys.map((key) => {
                const stored = draft.i18n.texts[active]?.[key]
                const value = stored?.trim() ? stored : homepageText(draft.i18n, active, key)
                const multiline = key === 'intro'
                const seed = seedTextsFor(active)[key] ?? ''
                return (
                  <div key={key} className="manage-copy-row">
                    <div className="manage-copy-head">
                      <label className="manage-label" htmlFor={`copy-${active}-${key}`}>
                        {t(LABELS[key])}
                      </label>
                      <button type="button" className="manage-btn-ghost" onClick={() => draft.setText(active, key, seed)}>
                        {t('manageLangReset')}
                      </button>
                    </div>
                    {multiline ? (
                      <textarea
                        id={`copy-${active}-${key}`}
                        className="manage-textarea"
                        rows={3}
                        value={value}
                        onChange={(event) => draft.setText(active, key, event.target.value)}
                      />
                    ) : (
                      <input
                        id={`copy-${active}-${key}`}
                        className={fieldClass}
                        value={value}
                        onChange={(event) => draft.setText(active, key, event.target.value)}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="manage-savebar">
        <p className="manage-status">{draft.status}</p>
        <button type="button" className="manage-btn-primary" disabled={draft.saving || !draft.ready} onClick={() => draft.save()}>
          {draft.saving ? t('manageSaving') : t('manageSave')}
        </button>
      </div>
    </section>
  )
}
