/**
 * Fails the build when the homepage can load the chart chunk, when two
 * output chunks import each other, or when recharts is a dependency and
 * no chart chunk was emitted.
 *
 * Usage: tsx scripts/check-chunks.ts
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Stable class name from recharts. The import map only mentions the filename. */
const CHART_MARKER = 'recharts-wrapper'

export function checkDist(distDir: string, packageJsonPath?: string): void {
  const html = readFileSync(join(distDir, 'index.html'), 'utf8')
  const assetsDir = join(distDir, 'assets')
  const files = new Map(
    readdirSync(assetsDir)
      .filter((name) => name.endsWith('.js'))
      .map((name) => [name, readFileSync(join(assetsDir, name), 'utf8')]),
  )

  const graph = new Map([...files.keys()].map((name) => [name, staticImports(files.get(name) ?? '', files)]))
  assertNoCycles(graph)

  const chartChunks = [...files.keys()].filter((name) => files.get(name)?.includes(CHART_MARKER))
  if (dependsOnRecharts(packageJsonPath, files) && chartChunks.length === 0) {
    throw new Error('recharts is a dependency but the build has no chart chunk')
  }

  const reachable = reachableFrom(htmlEntries(html, files), graph)
  const loaded = chartChunks.filter((name) => reachable.has(name))
  if (loaded.length > 0) {
    throw new Error(`homepage can load the chart chunk: ${loaded.join(', ')}`)
  }
}

function dependsOnRecharts(packageJsonPath: string | undefined, files: Map<string, string>): boolean {
  if (packageJsonPath) {
    const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    if (pkg.dependencies?.recharts || pkg.devDependencies?.recharts) return true
  }
  for (const code of files.values()) {
    if (/from\s*["']recharts["']/.test(code) || /require\(\s*["']recharts["']\)/.test(code)) return true
  }
  return false
}

function staticImports(code: string, files: Map<string, string>): string[] {
  const names = new Set<string>()
  for (const match of code.matchAll(/(?:from\s*|import\s*)["']\.\/([^"']+\.js)["']/g)) {
    if (files.has(match[1])) names.add(match[1])
  }
  return [...names]
}

function htmlEntries(html: string, files: Map<string, string>): string[] {
  const names: string[] = []
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    const name = assetName(match[1])
    if (name && files.has(name)) names.push(name)
  }
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel=["']modulepreload["']/i.test(match[0])) continue
    const href = /\bhref=["']([^"']+)["']/i.exec(match[0])
    const name = href ? assetName(href[1]) : ''
    if (name && files.has(name)) names.push(name)
  }
  return names
}

function assetName(url: string): string {
  const path = url.split('?')[0]?.split('#')[0] ?? ''
  const name = path.slice(path.lastIndexOf('/') + 1)
  return name.endsWith('.js') ? name : ''
}

function assertNoCycles(graph: Map<string, string[]>): void {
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
}

function reachableFrom(roots: readonly string[], graph: Map<string, string[]>): Set<string> {
  const reachable = new Set<string>()
  const pending = [...roots]
  while (pending.length > 0) {
    const name = pending.pop()
    if (!name || reachable.has(name)) continue
    reachable.add(name)
    pending.push(...(graph.get(name) ?? []))
  }
  return reachable
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invoked) {
  const root = join(import.meta.dirname, '..')
  checkDist(join(root, 'dist'), join(root, 'package.json'))
  console.log('chunk graph: the homepage does not load the chart, and no chunks import each other in a cycle')
}
