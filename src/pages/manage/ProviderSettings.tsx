import { useEffect, useState } from 'react'
import { dashboardRequest } from '../../hooks/useStats'
import { useManageCopy } from '../../manage/useManageCopy'
import type { SecretWrites, SettingsInput, SettingsView } from '../../../api/stats/_settings'
import { VISITOR_PROVIDERS, type VisitorProviderId } from '../../../api/stats/_providers/types'

function secretPlaceholder(field: { state: string; hint: string | null }, unset: string, managed: string): string {
  if (field.state === 'env') return managed
  if (field.state === 'set') return field.hint ? `••••${field.hint}` : '••••'
  return unset
}

export function ProviderSettings({
  token,
  settings,
  onCommit,
  saving,
  notice,
  dirtyRef,
}: {
  token: string
  settings: SettingsView | null
  onCommit: (payload: { settings: SettingsInput; secrets?: SecretWrites }) => boolean
  saving: boolean
  notice?: string | null
  dirtyRef?: { current: boolean }
}) {
  if (!settings) return null
  return (
    <ProviderForm
      key={JSON.stringify(settings)}
      token={token}
      settings={settings}
      onCommit={onCommit}
      saving={saving}
      notice={notice}
      dirtyRef={dirtyRef}
    />
  )
}

function ProviderForm({
  token,
  settings,
  onCommit,
  saving,
  notice,
  dirtyRef,
}: {
  token: string
  settings: SettingsView
  onCommit: (payload: { settings: SettingsInput; secrets?: SecretWrites }) => boolean
  saving: boolean
  notice?: string | null
  dirtyRef?: { current: boolean }
}) {
  const { t } = useManageCopy()
  const [timezone, setTimezone] = useState(settings.timezone.value)
  const [defaultProvider, setDefaultProvider] = useState(settings.defaultProvider ?? '')
  const [inject, setInject] = useState(settings.inject)
  const [goatSite, setGoatSite] = useState(settings.goatcounter.site.value)
  const [cfAccount, setCfAccount] = useState(settings.cloudflare.accountId.value)
  const [cfTag, setCfTag] = useState(settings.cloudflare.siteTag.value)
  const [umamiUrl, setUmamiUrl] = useState(settings.umami.apiUrl.value)
  const [umamiId, setUmamiId] = useState(settings.umami.websiteId.value)
  const [umamiUser, setUmamiUser] = useState(settings.umami.username.value)
  const [secrets, setSecrets] = useState<Record<string, string>>({})
  const [cleared, setCleared] = useState<Record<string, boolean>>({})
  const [status, setStatus] = useState<string | null>(null)

  function documentSettings(): { settings: SettingsInput; secrets?: SecretWrites } {
    const writes: SecretWrites = {}
    const assign = (key: keyof SecretWrites, formKey: string) => {
      if (cleared[formKey]) writes[key] = null
      else if (secrets[formKey]?.trim()) writes[key] = secrets[formKey].trim()
    }
    assign('goatcounterApiKey', 'goat')
    assign('cloudflareApiToken', 'cf')
    assign('umamiApiKey', 'umamiKey')
    assign('umamiPassword', 'umamiPassword')
    return {
      settings: {
        timezone,
        defaultProvider: defaultProvider ? (defaultProvider as VisitorProviderId) : null,
        inject,
        umami: { apiUrl: umamiUrl, websiteId: umamiId, username: umamiUser },
        goatcounter: { site: goatSite },
        cloudflare: { accountId: cfAccount, siteTag: cfTag },
      },
      ...(Object.keys(writes).length > 0 ? { secrets: writes } : {}),
    }
  }

  function save() {
    setStatus(null)
    onCommit(documentSettings())
  }

  async function test(provider: VisitorProviderId) {
    setStatus(null)
    try {
      const response = await fetch(
        '/api/stats/provider-test',
        dashboardRequest(token, { method: 'POST', body: JSON.stringify({ provider, draft: documentSettings() }) }),
      )
      if (!response.ok && response.status !== 200) {
        const failed = (await response.json().catch(() => ({}))) as { error?: string }
        setStatus(`${t('manageTestFail')}: ${failed.error ?? response.status}`)
        return
      }
      const body = (await response.json()) as { ok?: boolean; error?: string }
      setStatus(body.ok ? t('manageTestOk') : `${t('manageTestFail')}: ${body.error ?? ''}`)
    } catch {
      setStatus(t('manageNetwork'))
    }
  }

  const managed = t('manageManagedByEnv')
  const unset = t('manageSecretUnset')
  const dirty =
    timezone !== settings.timezone.value ||
    defaultProvider !== (settings.defaultProvider ?? '') ||
    JSON.stringify(inject) !== JSON.stringify(settings.inject) ||
    goatSite !== settings.goatcounter.site.value ||
    cfAccount !== settings.cloudflare.accountId.value ||
    cfTag !== settings.cloudflare.siteTag.value ||
    umamiUrl !== settings.umami.apiUrl.value ||
    umamiId !== settings.umami.websiteId.value ||
    umamiUser !== settings.umami.username.value ||
    Object.values(secrets).some((value) => value.trim() !== '') ||
    Object.values(cleared).some(Boolean)
  useEffect(() => {
    if (dirtyRef) dirtyRef.current = dirty
  })

  return (
    <section className="manage-block">
      <div className="manage-panel manage-panel-pad">
        <h2 className="manage-block-title">{t('manageSettings')}</h2>
        <p className="manage-note">{t('manageKeepSecret')}</p>
        <label className="manage-label">
          {t('manageTimezoneField')}
          <input className="manage-field" value={timezone} disabled={settings.timezone.locked} onChange={(event) => setTimezone(event.target.value)} />
          {settings.timezone.locked ? <span className="manage-hint">{managed}</span> : null}
        </label>
        <label className="manage-label">
          {t('manageDefaultProvider')}
          <select className="manage-select" value={defaultProvider} onChange={(event) => setDefaultProvider(event.target.value)}>
            <option value="">{t('manageProviderAuto')}</option>
            {VISITOR_PROVIDERS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="manage-block">
          <legend className="manage-group-title">{t('manageInject')}</legend>
          {(['umami', 'goatcounter', 'cloudflare'] as const).map((id) => (
            <label key={id} className="manage-check">
              <input
                type="checkbox"
                checked={inject[id]}
                onChange={(event) => setInject((current) => ({ ...current, [id]: event.target.checked }))}
              />
              {id}
            </label>
          ))}
        </fieldset>

        <div className="manage-form-grid">
          <label className="manage-label">
            GoatCounter site
            <input className="manage-field" value={goatSite} disabled={settings.goatcounter.site.locked} onChange={(event) => setGoatSite(event.target.value)} />
          </label>
          <div>
            <label className="manage-label">
              GOATCOUNTER_API_KEY
              <input
                className="manage-field"
                type="password"
                autoComplete="off"
                disabled={settings.goatcounter.apiKey.locked}
                placeholder={secretPlaceholder(settings.goatcounter.apiKey, unset, managed)}
                value={secrets.goat ?? ''}
                onChange={(event) => setSecrets((current) => ({ ...current, goat: event.target.value }))}
              />
            </label>
            <button type="button" className="manage-btn-ghost" onClick={() => setCleared((current) => ({ ...current, goat: true }))}>
              {t('manageClearSecret')}
            </button>
          </div>
          <label className="manage-label">
            CLOUDFLARE_ACCOUNT_ID
            <input className="manage-field" value={cfAccount} disabled={settings.cloudflare.accountId.locked} onChange={(event) => setCfAccount(event.target.value)} />
          </label>
          <label className="manage-label">
            CLOUDFLARE_WA_SITE_TAG
            <input className="manage-field" value={cfTag} disabled={settings.cloudflare.siteTag.locked} onChange={(event) => setCfTag(event.target.value)} />
          </label>
          <label className="manage-label">
            CLOUDFLARE_API_TOKEN
            <input
              className="manage-field"
              type="password"
              autoComplete="off"
              disabled={settings.cloudflare.apiToken.locked}
              placeholder={secretPlaceholder(settings.cloudflare.apiToken, unset, managed)}
              value={secrets.cf ?? ''}
              onChange={(event) => setSecrets((current) => ({ ...current, cf: event.target.value }))}
            />
          </label>
          <label className="manage-label">
            UMAMI_API_URL
            <input className="manage-field" value={umamiUrl} disabled={settings.umami.apiUrl.locked} onChange={(event) => setUmamiUrl(event.target.value)} />
          </label>
          <label className="manage-label">
            UMAMI_WEBSITE_ID
            <input className="manage-field" value={umamiId} disabled={settings.umami.websiteId.locked} onChange={(event) => setUmamiId(event.target.value)} />
          </label>
          <label className="manage-label">
            UMAMI_USERNAME
            <input className="manage-field" value={umamiUser} disabled={settings.umami.username.locked} onChange={(event) => setUmamiUser(event.target.value)} />
          </label>
          <label className="manage-label">
            UMAMI_API_KEY
            <input
              className="manage-field"
              type="password"
              autoComplete="off"
              disabled={settings.umami.apiKey.locked}
              placeholder={secretPlaceholder(settings.umami.apiKey, unset, managed)}
              value={secrets.umamiKey ?? ''}
              onChange={(event) => setSecrets((current) => ({ ...current, umamiKey: event.target.value }))}
            />
          </label>
          <label className="manage-label">
            Umami password
            <input
              className="manage-field"
              type="password"
              autoComplete="off"
              disabled={settings.umami.password.locked}
              placeholder={secretPlaceholder(settings.umami.password, unset, managed)}
              value={secrets.umamiPassword ?? ''}
              onChange={(event) => setSecrets((current) => ({ ...current, umamiPassword: event.target.value }))}
            />
          </label>
        </div>

        {status || notice ? <p className="manage-status">{status || notice}</p> : null}
        <div className="manage-savebar">
          <div className="manage-head-actions">
            {VISITOR_PROVIDERS.map((id) => (
              <button key={id} type="button" className="manage-btn" onClick={() => void test(id)}>
                {t('manageTest')} {id}
              </button>
            ))}
          </div>
          <button type="button" className="manage-btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? t('manageSaving') : t('manageSave')}
          </button>
        </div>
      </div>
    </section>
  )
}
