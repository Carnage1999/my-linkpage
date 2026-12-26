import { useManageCopy } from '../../manage/useManageCopy'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DailyClicks } from '../../../api/stats/_aggregate'
import { ChartTooltip } from './ChartTooltip'

export interface HeatmapLink {
  id: string
  label: string
  redisClicks: number
  providerClicks: number | null
}

export function LinkHeatmap({
  links,
  daily,
  showProvider,
  providerLabel,
}: {
  links: readonly HeatmapLink[]
  daily: readonly DailyClicks[]
  showProvider: boolean
  providerLabel: string
}) {
  const { t } = useManageCopy()
  const maxClicks = Math.max(...links.map((link) => link.redisClicks), 0)
  const chartData = daily.map((day) => ({
    date: day.date,
    clicks: Object.values(day.clicks).reduce((sum, count) => sum + count, 0),
  }))

  return (
    <section className="manage-block">
      <div className="manage-section-head">
        <h2 className="manage-block-title">{t('clickHeatmap')}</h2>
        {showProvider ? <p className="manage-note">{t('manageCompareNote')}</p> : null}
      </div>

      <div className="manage-panel">
        <div className="manage-table-wrap">
          <table className="manage-table">
            <thead>
              <tr>
                <th>{t('manageLink')}</th>
                <th className="is-num">{t('manageRedis')}</th>
                {showProvider ? <th className="is-num">{providerLabel}</th> : null}
              </tr>
            </thead>
            <tbody>
              {links.map((link) => {
                const width = maxClicks === 0 ? 0 : (link.redisClicks / maxClicks) * 100
                return (
                  <tr key={link.id}>
                    <td>
                      <div className="manage-bar-cell">
                        <span className="manage-bar-name">{link.label}</span>
                        <span className="manage-bar-track" aria-hidden="true">
                          <span
                            className="manage-bar-fill"
                            style={{ width: `${Math.max(width, link.redisClicks > 0 ? 4 : 0)}%` }}
                          />
                        </span>
                      </div>
                    </td>
                    <td className="is-num">{link.redisClicks.toLocaleString()}</td>
                    {showProvider ? (
                      <td className="is-num">{(link.providerClicks ?? 0).toLocaleString()}</td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="manage-block">
        <h2 className="manage-block-title">{t('manageDailyClicks')}</h2>
        <div className="manage-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
                tickFormatter={(value: string) => value.slice(5)}
                axisLine={{ stroke: 'var(--border)' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<ChartTooltip />}
                isAnimationActive={false}
                allowEscapeViewBox={{ x: true, y: true }}
                wrapperStyle={{ outline: 'none', zIndex: 4 }}
              />
              <Bar dataKey="clicks" name={t('manageDailyClicks')} fill="var(--border-strong)" isAnimationActive={false} />
              <Line
                type="monotone"
                dataKey="clicks"
                stroke="var(--accent)"
                strokeWidth={2}
                dot={false}
                tooltipType="none"
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}
