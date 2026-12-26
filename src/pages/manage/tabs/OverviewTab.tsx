import { useManageCopy } from '../../../manage/useManageCopy'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { percentChange, type StatsRange } from '../../../../api/stats/_dates'
import type { VisitorMetric, VisitorReport } from '../../../../api/stats/_providers/types'
import type { DashboardData } from '../../../hooks/useStats'
import { ChartTooltip } from '../ChartTooltip'
import { LinkHeatmap } from '../LinkHeatmap'

const RANGES: StatsRange[] = [7, 30, 90]

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  const rounded = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(rounded / 60)
  const rest = rounded % 60
  return `${minutes}m ${rest}s`
}

function formatRate(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return '—'
  return `${Math.round(rate * 100)}%`
}

function sumRecord(record: Record<string, number> | undefined): number {
  return Object.values(record ?? {}).reduce((sum, count) => sum + count, 0)
}

function Delta({ current, previous }: { current: number; previous: number | null | undefined }) {
  const { t } = useManageCopy()
  if (previous == null) return null
  const change = percentChange(current, previous)
  if (change == null) {
    return <p className="manage-delta is-change">{t('manageNew')}</p>
  }
  const sign = change > 0 ? '+' : ''
  return (
    <p className={`manage-delta${change === 0 ? '' : ' is-change'}`}>
      {sign}
      {change}% {t('manageVsPrevious')}
    </p>
  )
}

function Kpi({
  label,
  value,
  current,
  previous,
}: {
  label: string
  value: string
  current?: number
  previous?: number | null
}) {
  return (
    <div className="manage-kpi-item">
      <p className="manage-kpi-label">{label}</p>
      <p className="manage-kpi-value">{value}</p>
      {current != null ? <Delta current={current} previous={previous} /> : null}
    </div>
  )
}

function MetricList({ title, metrics }: { title: string; metrics: readonly VisitorMetric[] }) {
  const { t } = useManageCopy()
  const max = Math.max(...metrics.map((metric) => metric.count), 1)
  return (
    <section>
      <h2 className="manage-block-title">{title}</h2>
      {metrics.length === 0 ? (
        <p className="manage-empty">{t('manageNoData')}</p>
      ) : (
        <ul className="manage-removed">
          {metrics.map((metric) => (
            <li key={metric.name} className="manage-metric-row">
              <span className="manage-metric-name">{metric.name}</span>
              <span className="manage-bar-track" aria-hidden="true">
                <span
                  className="manage-bar-fill"
                  style={{ width: `${Math.max((metric.count / max) * 100, metric.count > 0 ? 4 : 0)}%` }}
                />
              </span>
              <span className="manage-metric-count">{metric.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function countText(value: number | null | undefined): string {
  if (value == null) return '—'
  return value.toLocaleString()
}

function VisitorKpis({ report }: { report: VisitorReport }) {
  const { t } = useManageCopy()
  const totals = report.totals
  const previous = report.previous
  return (
    <>
      <Kpi label={t('managePageviews')} value={countText(totals?.pageviews)} current={totals?.pageviews ?? undefined} previous={previous?.pageviews} />
      <Kpi label={t('manageVisitors')} value={countText(totals?.visitors)} current={totals?.visitors ?? undefined} previous={previous?.visitors} />
      <Kpi label={t('manageVisits')} value={countText(totals?.visits)} current={totals?.visits ?? undefined} previous={previous?.visits} />
      <Kpi label={t('manageBounce')} value={formatRate(totals?.bounceRate)} current={totals?.bounceRate ?? undefined} previous={previous?.bounceRate} />
      <Kpi label={t('manageAvgTime')} value={formatDuration(totals?.avgDuration)} />
    </>
  )
}

function VisitorBreakdowns({ report }: { report: VisitorReport }) {
  const { t } = useManageCopy()
  const series = report.timeseries
  return (
    <div className="manage-block">
      {series.length > 0 ? (
        <section>
          <h2 className="manage-block-title">{t('managePageviews')}</h2>
          <div className="manage-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
                  tickFormatter={(value: string) => value.slice(5)}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  content={<ChartTooltip />}
                  isAnimationActive={false}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ outline: 'none', zIndex: 4 }}
                />
                <Bar dataKey="pageviews" name={t('managePageviews')} fill="var(--border-strong)" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}
      <div className="manage-metrics">
        <MetricList title={t('manageReferrers')} metrics={report.referrers ?? []} />
        <MetricList title={t('manageCountries')} metrics={report.countries ?? []} />
        <MetricList title={t('manageDevices')} metrics={report.devices ?? []} />
        <MetricList title={t('manageBrowsers')} metrics={report.browsers ?? []} />
        <MetricList title={t('manageOs')} metrics={report.os ?? []} />
      </div>
    </div>
  )
}

export function OverviewTab({
  data,
  report,
  showProvider,
  providerLabel,
  labels,
  days,
  loading,
  onDays,
  onRefresh,
  onExport,
}: {
  data: DashboardData
  report: VisitorReport | null
  showProvider: boolean
  providerLabel: string
  labels: Map<string, string>
  days: StatsRange
  loading: boolean
  onDays: (range: StatsRange) => void
  onRefresh: () => void
  onExport: () => void
}) {
  const { t } = useManageCopy()
  const linkClicks = report?.linkClicks ?? {}
  const heatmapLinks = data.configuredIds.map((id) => ({
    id,
    label: labels.get(id) ?? id,
    redisClicks: data.periodTotals[id] ?? 0,
    providerClicks: showProvider ? (linkClicks[id] ?? 0) : null,
  }))
  const periodClicks = sumRecord(data.periodTotals)
  const previousClicks = sumRecord(data.previousPeriodTotals)
  const today = data.daily[data.daily.length - 1]
  const todayClicks = sumRecord(today?.clicks)
  const firstDate = data.daily[0]?.date
  const lastDate = data.daily[data.daily.length - 1]?.date
  const rangeLabel =
    firstDate && lastDate ? `${firstDate} – ${lastDate}` : `${days}`

  return (
    <div>
      <div className="manage-section-head">
        <div>
          <h2 className="manage-heading">{t('manageTabOverview')}</h2>
          <p className="manage-subhead">
            {t('manageTimezone')}: {data.timezone} · {rangeLabel}
          </p>
        </div>
        <div className="manage-head-actions">
          <div className="manage-range" role="group" aria-label={t('manageRange')}>
            {RANGES.map((range) => (
              <button
                key={range}
                type="button"
                className="manage-range-btn"
                onClick={() => onDays(range)}
                aria-pressed={days === range}
              >
                {range}
              </button>
            ))}
          </div>
          <button type="button" className="manage-btn" onClick={onRefresh} disabled={loading}>
            {loading ? t('manageRefreshing') : t('manageRefresh')}
          </button>
          <button type="button" className="manage-btn" onClick={onExport}>
            {t('manageExportCsv')}
          </button>
        </div>
      </div>

      <div className="manage-kpi">
        <Kpi label={t('managePeriodClicks')} value={periodClicks.toLocaleString()} current={periodClicks} previous={previousClicks} />
        <Kpi label={t('manageToday')} value={todayClicks.toLocaleString()} />
        <Kpi label={t('manageLinksTracked')} value={String(data.configuredIds.length)} />
        {report?.configured && !report.unavailable ? <VisitorKpis report={report} /> : null}
      </div>
      {data.removed.length > 0 ? (
        <p className="manage-note">{t('manageRemovedHint', { count: data.removed.length })}</p>
      ) : null}
      {report?.configured && report.unavailable ? <p className="manage-note">{t('manageUnavailable')}</p> : null}
      <LinkHeatmap links={heatmapLinks} daily={data.daily} showProvider={showProvider} providerLabel={providerLabel} />
      {data.removed.length > 0 ? (
        <section className="manage-block">
          <h2 className="manage-block-title">{t('manageRemoved')}</h2>
          <ul className="manage-removed">
            {data.removed.map((link) => (
              <li key={link.id}>
                <span className="manage-mono">{link.id}</span>
                <span className="manage-mono">{link.period.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {report?.configured && !report.unavailable ? <VisitorBreakdowns report={report} /> : null}
    </div>
  )
}
