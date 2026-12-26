import { describe, expect, it } from 'vitest'
import { buildClickCsv } from '../pages/manage/clickCsv'

function periodCsv(label: string, id = 'github'): string {
  return buildClickCsv(
    [{ id, label, status: 'active', redisClicks: 1, providerClicks: null }],
    [],
  )
}

describe('buildClickCsv', () => {
  it('leaves ordinary labels unchanged', () => {
    const csv = periodCsv('GitHub')
    expect(csv).toContain('period,,github,GitHub,active,1,')
  })

  it('neutralizes spreadsheet formula prefixes', () => {
    expect(periodCsv('=1+1')).toContain("period,,github,'=1+1,active,1,")
    expect(periodCsv('+SUM(A1)')).toContain("period,,github,'+SUM(A1),active,1,")
    expect(periodCsv('-2+3')).toContain("period,,github,'-2+3,active,1,")
    expect(periodCsv('@cmd')).toContain("period,,github,'@cmd,active,1,")
    expect(periodCsv('\t=1+1')).toContain("'\t=1+1")
    expect(periodCsv('\r=1+1')).toContain('"\'\r=1+1"')
    expect(periodCsv('  =HYPERLINK("http://evil")')).toContain('"\'  =HYPERLINK(""http://evil"")"')
  })

  it('escapes commas, quotes, and newlines per RFC 4180', () => {
    expect(periodCsv('Hello, world')).toContain('period,,github,"Hello, world",active,1,')
    expect(periodCsv('Say "hello"')).toContain('period,,github,"Say ""hello""",active,1,')
    expect(periodCsv('line1\nline2')).toContain('period,,github,"line1\nline2",active,1,')
    expect(periodCsv('line1\r\nline2')).toContain('period,,github,"line1\r\nline2",active,1,')
  })
})
