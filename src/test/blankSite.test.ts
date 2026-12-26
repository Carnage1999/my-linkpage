import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import handler from '../../api/site-config'
import { __resetSiteCache, seedSiteConfig } from '../../api/stats/_site-store'
import { __resetScriptCache } from '../../api/stats/scripts'
import { installMemoryRedis } from './memoryRedis'

const PERSONAL = /Han-che|github|bluesky|telegram|linkedin|link\.w1999\.me|Hi, I'm Wang/i

function walk(dir: string, files: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.git') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, files)
    else files.push(path)
  }
  return files
}

describe('blank site bootstrap', () => {
  it('keeps no static site config file and no references to it', () => {
    const needle = ['siteConfig', 'json'].join('.')
    const hits = walk('.').filter((path) => {
      if (path.endsWith(needle)) return true
      try {
        return readFileSync(path, 'utf8').includes(needle)
      } catch {
        return false
      }
    })
    expect(hits).toEqual([])
  })

  it('bootstraps an empty Redis document with no personal links', async () => {
    const blank = seedSiteConfig()
    expect(blank.socials).toEqual([])
    expect(blank.site).toEqual({ name: 'Link Page', domain: 'example.com' })
    expect(JSON.stringify(blank)).not.toMatch(PERSONAL)

    const redis = installMemoryRedis()
    __resetSiteCache()
    __resetScriptCache()
    const response = await handler(new Request('https://link.example/api/site-config'))
    expect(response.status).toBe(200)
    const body = (await response.json()) as { socials: unknown[]; site: { name: string } }
    expect(body.socials).toEqual([])
    expect(body.site.name).toBe('Link Page')
    expect(JSON.stringify(body)).not.toMatch(PERSONAL)
    redis.restore()
  })
})
