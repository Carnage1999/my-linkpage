export interface CsvLinkRow {
  id: string
  label: string
  status: 'active' | 'removed'
  redisClicks: number
  providerClicks: number | null
}

export interface CsvDayRow {
  date: string
  id: string
  label: string
  redisClicks: number
}

const FORMULA_TRIGGER = /^[=+\-@\t\r]/
const FORMULA_AFTER_SPACE = /^\s+[=+\-@\t\r]/

function neutralizeFormula(text: string): string {
  if (FORMULA_TRIGGER.test(text) || FORMULA_AFTER_SPACE.test(text)) return `'${text}`
  return text
}

function cell(value: string | number): string {
  const text = neutralizeFormula(String(value))
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

export function buildClickCsv(
  links: readonly CsvLinkRow[],
  days: readonly CsvDayRow[],
  visitors?: { provider: string; rows: Array<{ kind: string; name: string; count: number }> },
): string {
  const header = ['section', 'date', 'id', 'label', 'status', 'redis_clicks', 'provider_clicks']
  const lines = [header.join(',')]
  for (const link of links) {
    lines.push(
      [
        'period',
        '',
        link.id,
        link.label,
        link.status,
        link.redisClicks,
        link.providerClicks ?? '',
      ]
        .map(cell)
        .join(','),
    )
  }
  for (const day of days) {
    lines.push(
      ['day', day.date, day.id, day.label, 'active', day.redisClicks, ''].map(cell).join(','),
    )
  }
  if (visitors) {
    for (const row of visitors.rows) {
      lines.push(['visitor', visitors.provider, row.kind, row.name, '', row.count, ''].map(cell).join(','))
    }
  }
  return `${lines.join('\n')}\n`
}
