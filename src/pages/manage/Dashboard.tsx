import { useEffect, useMemo, useRef, useState } from 'react'
import { useManageCopy } from '../../manage/useManageCopy'
import { useSearchParams } from 'react-router-dom'
import type { StatsRange } from '../../../api/stats/_dates'
import type { VisitorProviderId } from '../../../api/stats/_providers/types'
import { useDashboard, useVisitorReport, useVisitorSettings } from '../../hooks/useStats'
import { useSiteConfig } from '../../hooks/useSiteConfig'
import { MANAGE_LANGUAGES } from '../../manage/copy'
import { buildClickCsv } from './clickCsv'
import { preferredProvider, providerName } from './providers'
import { AnalyticsTab } from './tabs/AnalyticsTab'
import { DataTab } from './tabs/DataTab'
import { LanguagesTab } from './tabs/LanguagesTab'
import { LinksTab } from './tabs/LinksTab'
import { OverviewTab } from './tabs/OverviewTab'
import { SiteTab } from './tabs/SiteTab'
import { ThemeToggle } from './ThemeToggle'
import { useSiteDraft } from './useSiteDraft'

const TABS = ['overview', 'site', 'languages', 'links', 'analytics', 'data'] as const
type ManageTab = (typeof TABS)[number]

const TAB_LABEL = {
  overview: 'manageTabOverview',
  site: 'manageTabSite',
  languages: 'manageTabLanguages',
  links: 'manageTabLinks',
  analytics: 'manageTabAnalytics',
  data: 'manageTabData',
} as const

function isTab(value: string | null): value is ManageTab {
  return TABS.some((tab) => tab === value)
}

export function Dashboard({ token, logout }: { token: string; logout: () => void }) {
  const { t, language, setLanguage } = useManageCopy()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const tab: ManageTab = isTab(rawTab) ? rawTab : 'overview'
  const { socials } = useSiteConfig()
  const [days, setDays] = useState<StatsRange>(30)
  const [chosen, setChosen] = useState<VisitorProviderId | null>(null)
  const { data, loading, error, unauthorized, refetch } = useDashboard(token, days)
  const { settings, unauthorized: settingsDenied, reload } = useVisitorSettings(token)
  const provider = chosen ?? preferredProvider(settings)
  const { report, unauthorized: visitorDenied } = useVisitorReport(token, days, provider)
  const draft = useSiteDraft(token, settings, () => void reload(), logout)
  const analyticsDirty = useRef(false)

  useEffect(() => {
    if (unauthorized || settingsDenied || visitorDenied) logout()
  }, [unauthorized, settingsDenied, visitorDenied, logout])

  const labels = useMemo(() => new Map(socials.map((social) => [social.id, social.label])), [socials])

  function selectTab(next: ManageTab) {
    if (next === tab) return
    const contentDirty = draft.dirty
    const providerDirty = tab === 'analytics' && analyticsDirty.current
    if ((contentDirty || providerDirty) && !window.confirm(t('manageUnsaved'))) return
    analyticsDirty.current = false
    const params = new URLSearchParams(searchParams)
    if (next === 'overview') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params)
    requestAnimationFrame(() => document.getElementById(`manage-tab-${next}`)?.focus())
  }

  function onTabKey(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = TABS.indexOf(tab)
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? (index + 1) % TABS.length
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? (index + TABS.length - 1) % TABS.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? TABS.length - 1
              : -1
    if (next < 0) return
    event.preventDefault()
    selectTab(TABS[next])
  }

  if (loading && !data) {
    return (
      <main className="manage-page">
        <p className="manage-loading">{t('manageLoading')}</p>
      </main>
    )
  }

  if (error || !data) {
    return (
      <main className="manage-error">
        <p>{t('manageNetwork')}</p>
        <button type="button" className="manage-btn" onClick={logout}>
          {t('manageSignOut')}
        </button>
      </main>
    )
  }

  const clicks = data
  const showProvider = Boolean(report?.configured && !report.unavailable && report.linkClicks)
  const linkClicks = report?.linkClicks ?? {}
  const providerLabel = provider ? providerName(provider, (key) => t(key)) : ''

  function exportCsv() {
    const csv = buildClickCsv(
      [
        ...clicks.configuredIds.map((id) => ({
          id,
          label: labels.get(id) ?? id,
          status: 'active' as const,
          redisClicks: clicks.periodTotals[id] ?? 0,
          providerClicks: showProvider ? (linkClicks[id] ?? 0) : null,
        })),
        ...clicks.removed.map((link) => ({
          id: link.id,
          label: link.id,
          status: 'removed' as const,
          redisClicks: link.period,
          providerClicks: showProvider ? (linkClicks[link.id] ?? 0) : null,
        })),
      ],
      clicks.daily.flatMap((day) =>
        clicks.configuredIds.map((id) => ({
          date: day.date,
          id,
          label: labels.get(id) ?? id,
          redisClicks: day.clicks[id] ?? 0,
        })),
      ),
      report && provider
        ? {
            provider,
            rows: (['referrers', 'countries', 'devices', 'browsers', 'os'] as const).flatMap((kind) =>
              (report[kind] ?? []).map((row) => ({ kind, name: row.name, count: row.count })),
            ),
          }
        : undefined,
    )
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `clicks-${days}d.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="manage-page">
      <header className="manage-topbar">
        <div className="manage-topbar-row">
          <div className="manage-brand">
            <a className="manage-domain" href="/">
              {t('manageBack')}
            </a>
            <h1 className="manage-title">{t('manageTitle')}</h1>
          </div>
          <div className="manage-topbar-actions">
            <div className="manage-langs" role="group" aria-label={t('manageKeyLanguage')}>
              {MANAGE_LANGUAGES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className="manage-lang-btn"
                  onClick={() => setLanguage(item.code)}
                  aria-pressed={language === item.code}
                >
                  {item.shortLabel}
                </button>
              ))}
            </div>
            <ThemeToggle />
            <button type="button" className="manage-btn" onClick={logout}>
              {t('manageSignOut')}
            </button>
          </div>
        </div>
      </header>

      <nav className="manage-tabs-wrap" aria-label={t('manageTabs')}>
        <div
          role="tablist"
          aria-label={t('manageTabs')}
          className="manage-tabs"
          onKeyDown={onTabKey}
        >
          {TABS.map((id) => (
            <button
              key={id}
              id={`manage-tab-${id}`}
              type="button"
              role="tab"
              className="manage-tab"
              aria-selected={tab === id}
              aria-controls={`manage-panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => selectTab(id)}
            >
              {t(TAB_LABEL[id])}
            </button>
          ))}
        </div>
      </nav>

      <main className="manage-main">
        <div role="tabpanel" id={`manage-panel-${tab}`} aria-labelledby={`manage-tab-${tab}`}>
          {tab === 'overview' ? (
            <OverviewTab
              data={data}
              report={report}
              showProvider={showProvider}
              providerLabel={providerLabel}
              labels={labels}
              days={days}
              loading={loading}
              onDays={setDays}
              onRefresh={() => void refetch()}
              onExport={exportCsv}
            />
          ) : null}
          {tab === 'site' ? <SiteTab draft={draft} /> : null}
          {tab === 'languages' ? <LanguagesTab draft={draft} /> : null}
          {tab === 'links' ? <LinksTab draft={draft} /> : null}
          {tab === 'analytics' ? (
            <AnalyticsTab
              token={token}
              settings={settings}
              provider={provider}
              dirtyRef={analyticsDirty}
              onCommit={draft.save}
              saving={draft.saving}
              notice={draft.status}
              onChoose={(id) => {
                setChosen(id)
                try {
                  localStorage.setItem('manage-visitor-provider', id)
                } catch {
                  /* ignore */
                }
              }}
            />
          ) : null}
          {tab === 'data' ? <DataTab draft={draft} /> : null}
        </div>
      </main>
    </div>
  )
}
