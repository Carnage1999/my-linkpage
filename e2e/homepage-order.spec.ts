import { expect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync } from 'node:fs'

const seed = JSON.parse(
  readFileSync(new URL('../public/siteConfig.json', import.meta.url), 'utf8')
) as {
  socials: Array<{ id: string; label: string; url: string }>
}

const CACHED = ['bluesky', 'github', 'x', 'line', 'telegram', 'linkedin']
const SAVED = ['bluesky', 'telegram', 'github', 'x', 'line', 'linkedin']

function document(ids: readonly string[], version = 33) {
  const byId = new Map(seed.socials.map((link) => [link.id, link]))
  return { ...seed, version, socials: ids.map((id) => ({ ...byId.get(id) })) }
}

let server: ChildProcess | null = null
let origin = ''

function startServer(): Promise<string> {
  server = spawn('pnpm', ['exec', 'tsx', 'e2e/homepage-order-server.ts'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return new Promise((resolve, reject) => {
    let output = ''
    const fail = (error: Error) => reject(error)
    server?.once('exit', (code) =>
      fail(new Error(`homepage order server exited ${code}: ${output}`))
    )
    server?.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    server?.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
      const match = output.match(/PORT (\d+)/)
      if (!match?.[1]) return
      server?.removeListener('exit', fail)
      resolve(`http://127.0.0.1:${match[1]}`)
    })
  })
}

async function store(body: unknown) {
  const response = await fetch(`${origin}/__test/replace`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
  expect(response.status).toBe(204)
}

async function expectOrder(page: Page, labels: RegExp[]) {
  await expect(page.locator('#social-links > li')).toHaveText(labels)
}

test.describe('homepage link updates', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async () => {
    origin = await startServer()
  })

  test.afterAll(() => {
    server?.kill()
  })

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem('theme', 'light')
    })
  })

  // Both documents stay at version 33 on purpose. A normal save increments
  // the version, which already changes the ETag. These two tests pin it so
  // a same-version body change is what the reload has to show.
  test('a reloaded homepage shows a saved link order', async ({ page }) => {
    test.setTimeout(60_000)
    await store(document(CACHED))
    await page.goto(`${origin}/`)
    await expectOrder(page, [
      /Bluesky/,
      /GitHub/,
      /X/,
      /Line/,
      /Telegram/,
      /LinkedIn/,
    ])

    await store(document(SAVED))
    await page.reload()
    await expectOrder(page, [
      /Bluesky/,
      /Telegram/,
      /GitHub/,
      /X/,
      /Line/,
      /LinkedIn/,
    ])
  })

  test('a reloaded homepage shows a saved link name and url', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    const cached = document(CACHED)
    await store(cached)
    await page.goto(`${origin}/`)
    await expect(page.locator('#social-links > li').first()).toContainText(
      'Bluesky'
    )
    await expect(page.locator('#social-links > li').first()).toContainText(
      'bsky.app/profile/w1999.me'
    )

    const saved = document(CACHED)
    const bluesky = saved.socials[0]
    if (!bluesky) throw new Error('missing bluesky link')
    saved.socials[0] = {
      ...bluesky,
      label: 'Sky mirror',
      url: 'https://bsky.app/profile/example.test',
    }
    await store(saved)
    await page.reload()
    await expect(page.locator('#social-links > li').first()).toContainText(
      'Sky mirror'
    )
    await expect(page.locator('#social-links > li').first()).toContainText(
      'bsky.app/profile/example.test'
    )
  })

  test('a reloaded homepage shows a normal version bump', async ({ page }) => {
    test.setTimeout(60_000)
    await store(document(CACHED, 33))
    await page.goto(`${origin}/`)
    await expectOrder(page, [
      /Bluesky/,
      /GitHub/,
      /X/,
      /Line/,
      /Telegram/,
      /LinkedIn/,
    ])

    await store(document(SAVED, 34))
    await page.reload()
    await expectOrder(page, [
      /Bluesky/,
      /Telegram/,
      /GitHub/,
      /X/,
      /Line/,
      /LinkedIn/,
    ])
  })
})
