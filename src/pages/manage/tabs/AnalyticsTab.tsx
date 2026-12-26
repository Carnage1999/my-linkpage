import { useManageCopy } from '../../../manage/useManageCopy'
import type { VisitorProviderId } from '../../../../api/stats/_providers/types'
import type { SecretWrites, SettingsInput, SettingsView } from '../../../../api/stats/_settings'
import { ProviderSettings } from '../ProviderSettings'
import { PROVIDER_ORDER, providerName } from '../providers'

export function AnalyticsTab({
  token,
  settings,
  provider,
  onChoose,
  onCommit,
  saving,
  notice,
  dirtyRef,
}: {
  token: string
  settings: SettingsView | null
  provider: VisitorProviderId | null
  onChoose: (id: VisitorProviderId) => void
  onCommit: (payload: { settings: SettingsInput; secrets?: SecretWrites }) => boolean
  saving: boolean
  notice?: string | null
  dirtyRef: { current: boolean }
}) {
  const { t } = useManageCopy()

  return (
    <div>
      <div className="manage-section-head">
        <h2 className="manage-heading">{t('manageTabAnalytics')}</h2>
      </div>
      <div className="manage-providers" role="group" aria-label={t('manageProvider')}>
        {PROVIDER_ORDER.map((id) => {
          const status = settings?.providers.find((item) => item.id === id)
          const enabled = Boolean(status?.configured)
          return (
            <button
              key={id}
              type="button"
              className="manage-provider"
              disabled={!enabled}
              title={enabled ? undefined : status?.missing.join(', ')}
              onClick={() => onChoose(id)}
              aria-pressed={provider === id}
            >
              {providerName(id, (key) => t(key))}
            </button>
          )
        })}
      </div>
      {settings?.providers.some((item) => !item.configured) ? (
        <p className="manage-note">
          {t('manageMissing')}:{' '}
          {settings.providers
            .filter((item) => !item.configured)
            .map((item) => `${providerName(item.id, (key) => t(key))} (${item.missing.join(', ')})`)
            .join(' · ')}
        </p>
      ) : null}
      <ProviderSettings token={token} settings={settings} onCommit={onCommit} saving={saving} notice={notice} dirtyRef={dirtyRef} />
    </div>
  )
}
