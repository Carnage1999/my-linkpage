/**
 * Fails the build when the homepage can load the chart chunk, or when
 * two output chunks import each other. That cycle is what kept /manage
 * from rendering after the recharts split.
 *
 * Usage: tsx scripts/check-chunks.ts
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const assetsDir = join(root, 'dist/assets')
const html = readFileSync(join(root, 'dist/index.html'), 'utf8')

if (/recharts|victory-vendor|\/d3-/.test(html)) {
  throw new Error('dist/index.html references the chart chunk')
}

const files = new Map(
  readdirSync(assetsDir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name, readFileSync(join(assetsDir, name), 'utf8')]),
)

function staticImports(code: string): string[] {
  return [...code.matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)].map((match) => match[1]).filter((name) => files.has(name))
}

const graph = new Map([...files.keys()].map((name) => [name, staticImports(files.get(name) ?? '')]))

const seen = new Set<string>()
function walk(name: string, path: string[]) {
  if (path.includes(name)) {
    const cycle = [...path.slice(path.indexOf(name)), name]
    throw new Error(`circular chunk import: ${cycle.join(' -> ')}`)
  }
  if (seen.has(name)) return
  seen.add(name)
  for (const dep of graph.get(name) ?? []) walk(dep, [...path, name])
}
for (const name of graph.keys()) walk(name, [])

const entry = [...files.keys()].find((name) => html.includes(`/assets/${name}`))
if (!entry) throw new Error('dist/index.html does not reference an entry chunk')

const reachable = new Set<string>()
const pending = [entry]
while (pending.length > 0) {
  const name = pending.pop()
  if (!name || reachable.has(name)) continue
  reachable.add(name)
  pending.push(...(graph.get(name) ?? []))
}

const chart = [...reachable].filter((name) => name.startsWith('recharts-') || name.startsWith('d3-'))
if (chart.length > 0) {
  throw new Error(`homepage statically imports the chart chunk: ${chart.join(', ')}`)
}

console.log('chunk graph: the homepage does not import the chart, and no chunks import each other in a cycle')
