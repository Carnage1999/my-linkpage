import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkDist } from '../../scripts/check-chunks'

function dist(files: Record<string, string>, packageJson?: string): string {
  const root = mkdtempSync(join(tmpdir(), 'chunks-'))
  mkdirSync(join(root, 'assets'))
  for (const [name, contents] of Object.entries(files)) {
    writeFileSync(join(root, name), contents)
  }
  if (packageJson) writeFileSync(join(root, 'package.json'), packageJson)
  return root
}

const chart = 'className:"recharts-wrapper"'
const app = 'export const page = "home"'

describe('checkDist', () => {
  it('rejects a circular chunk import', () => {
    const root = dist({
      'index.html': '<script type="module" src="/assets/a.js"></script>',
      'assets/a.js': 'import "./b.js"',
      'assets/b.js': 'import "./a.js"',
    })
    expect(() => checkDist(root)).toThrow(/circular chunk import: a\.js -> b\.js -> a\.js/)
  })

  it('rejects a recharts dependency that produced no chart chunk', () => {
    const root = dist(
      {
        'index.html': '<script type="module" src="/assets/app.js"></script>',
        'assets/app.js': 'import "recharts"',
      },
      JSON.stringify({ dependencies: { recharts: '1.0.0' } }),
    )
    expect(() => checkDist(root, join(root, 'package.json'))).toThrow(/no chart chunk/)
  })

  it('rejects a homepage that reaches the chart through modulepreload', () => {
    const root = dist({
      'index.html':
        '<script type="module" src="/assets/app.js"></script><link rel="modulepreload" href="/assets/vendor.js">',
      'assets/app.js': app,
      'assets/vendor.js': chart,
    })
    expect(() => checkDist(root)).toThrow(/homepage can load the chart chunk: vendor\.js/)
  })

  it('accepts a chart chunk the homepage does not load', () => {
    const root = dist(
      {
        'index.html': '<script type="module" src="/assets/app.js"></script>',
        'assets/app.js': app,
        'assets/manage.js': 'import "./chart.js"',
        'assets/chart.js': chart,
      },
      JSON.stringify({ dependencies: { recharts: '1.0.0' } }),
    )
    expect(() => checkDist(root, join(root, 'package.json'))).not.toThrow()
  })
})
