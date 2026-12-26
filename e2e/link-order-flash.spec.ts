import { expect, test, type Page } from '@playwright/test'
import { siteDocument } from '../src/test/fixtures/siteDocument'

const seed = siteDocument as {
  socials: Array<{ id: string; label: string; url: string }>
}

const SEED_LABELS = seed.socials.map((link) => link.label)
const LIVE_IDS = ['x', 'line', 'github', 'linkedin', 'bluesky', 'telegram']
const LIVE_LABELS = ['X', 'Line', 'GitHub', 'LinkedIn', 'Bluesky', 'Telegram']

function liveDocument() {
  const byId = new Map(seed.socials.map((link) => [link.id, link]))
  return {
    ...seed,
    version: 31,
    socials: LIVE_IDS.map((id) => {
      const link = byId.get(id)
      if (!link) throw new Error(`missing ${id}`)
      return link
    }),
  }
}

async function installOrderProbe(page: Page) {
  await page.addInitScript(() => {
    const sequences: string[] = []
    const read = () =>
      [...document.querySelectorAll('#social-links .link-label')]
        .map((node) => (node.textContent || '').trim())
        .filter(Boolean)
        .join(' → ')
    const record = () => {
      const key = read()
      if (!key) return
      if (sequences.at(-1) !== key) sequences.push(key)
    }
    const boot = () => {
      record()
      new MutationObserver(record).observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
      })
    }
    if (document.documentElement) boot()
    else document.addEventListener('DOMContentLoaded', boot, { once: true })
    ;(window as Window & { __linkOrders?: string[] }).__linkOrders = sequences
  })
}

async function recordedOrders(page: Page) {
  return page.evaluate(
    () => (window as Window & { __linkOrders?: string[] }).__linkOrders ?? []
  )
}

async function delayLiveConfig(page: Page) {
  await page.route('**/api/site-config**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 120))
    await route.fulfill({
      json: liveDocument(),
      headers: { etag: '"site-live"', 'cache-control': 'no-cache' },
    })
  })
}

test.describe('homepage link order flash', () => {
  test('cold load never paints the stored fixture order', async ({ page }) => {
    await installOrderProbe(page)
    await delayLiveConfig(page)
    await page.goto('/')
    await expect(page.locator('#social-links .link-label')).toHaveText(LIVE_LABELS)
    const orders = await recordedOrders(page)
    expect(orders.length).toBeGreaterThan(0)
    expect(orders).not.toContain(SEED_LABELS.join(' → '))
    expect(new Set(orders)).toEqual(new Set([LIVE_LABELS.join(' → ')]))
  })

  test('hard reload paints the cached live order with no jump', async ({
    page,
  }) => {
    await installOrderProbe(page)
    await delayLiveConfig(page)
    await page.goto('/')
    await expect(page.locator('#social-links .link-label')).toHaveText(LIVE_LABELS)

    await page.reload()
    await expect(page.locator('#social-links .link-label')).toHaveText(LIVE_LABELS)
    const orders = await recordedOrders(page)
    expect(orders.length).toBeGreaterThan(0)
    expect(orders[0]).toBe(LIVE_LABELS.join(' → '))
    expect(orders).not.toContain(SEED_LABELS.join(' → '))
    expect(new Set(orders)).toEqual(new Set([LIVE_LABELS.join(' → ')]))
  })

  test('cold API failure shows an error and Retry recovers', async ({ page }) => {
    let fail = true
    await page.route('**/api/site-config**', async (route) => {
      if (fail) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'down' }),
        })
        return
      }
      await route.fulfill({
        json: liveDocument(),
        headers: { etag: '"site-live"', 'cache-control': 'no-cache' },
      })
    })
    await page.goto('/')
    await expect(page.getByRole('alert')).toHaveText("Couldn't load links.")
    await expect(page.locator('#social-links .link-label')).toHaveCount(0)
    for (const label of SEED_LABELS) {
      await expect(page.locator('#social-links .link-label', { hasText: label })).toHaveCount(0)
    }
    fail = false
    await page.getByRole('button', { name: 'Reload' }).click()
    await expect(page.locator('#social-links .link-label')).toHaveText(LIVE_LABELS)
  })
})
