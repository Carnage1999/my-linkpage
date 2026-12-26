import { test, expect, type BrowserContext, type Page, type Request } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { cookieHeader } from './requestCookies'

async function waitForAnimations(page: Page) {
  await page.evaluate(async () => {
    const frame = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve())
      })
    await frame()
    await frame()
    const deadline = performance.now() + 5000
    while (performance.now() < deadline) {
      const active = document
        .getAnimations()
        .filter((animation) => animation.playState === 'running' || animation.playState === 'pending')
      if (active.length === 0) return
      await Promise.all(active.map((animation) => animation.finished.catch(() => undefined)))
      await frame()
    }
    throw new Error('CSS animations did not finish')
  })
}

async function waitForHomepageReady(page: Page) {
  await expect(page.locator('#social-links')).toHaveAttribute('data-state', 'ready')
  await waitForAnimations(page)
}

async function resetStorage(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForLoadState('domcontentloaded')
  await waitForHomepageReady(page)
}

test.describe('Accessibility (axe-core)', () => {
  test.beforeEach(async ({ page }) => {
    await resetStorage(page)
  })

  test('light mode has no a11y violations', async ({ page }) => {
    // Ensure content is fully rendered
    await expect(page.getByRole('heading', { name: /Hi, I'm Wang/i })).toBeVisible()
    await waitForHomepageReady(page)

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze()

    expect(results.violations).toEqual([])
  })

  test('dark mode has no a11y violations', async ({ page }) => {
    await page.getByRole('switch').click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await waitForHomepageReady(page)

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze()

    expect(results.violations).toEqual([])
  })

  test('Chinese locale has no a11y violations', async ({ page }) => {
    await page.getByRole('button', { name: /EN/i }).click()
    await page.getByRole('option', { name: '正體中文' }).click()
    await expect(page.getByText('嗨，我是 Wang')).toBeVisible()
    await expect(page.locator('.lang-menu')).toHaveCount(0)
    await waitForHomepageReady(page)

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze()

    expect(results.violations).toEqual([])
  })
})

const DATA = {
  timezone: 'Asia/Taipei',
  days: 30,
  totals: { github: 9 },
  periodTotals: { github: 5 },
  previousPeriodTotals: { github: 2 },
  daily: [{ date: '2026-11-10', clicks: { github: 5 } }],
  configuredIds: ['github'],
  removed: [],
}

const VISITORS = {
  provider: 'umami',
  configured: true,
  totals: { pageviews: 20, visitors: 8, visits: 10, bounceRate: 0.3, avgDuration: 10 },
  previous: { pageviews: 10, visitors: 4, visits: 5, bounceRate: 0.4, avgDuration: 8 },
  timeseries: [{ date: '2026-11-10', pageviews: 20, visitors: 8 }],
  referrers: [{ name: 'github.com', count: 4 }],
  countries: [{ name: 'TW', count: 6 }],
  devices: [{ name: 'desktop', count: 7 }],
  browsers: [{ name: 'chrome', count: 5 }],
  os: [],
  linkClicks: { github: 2 },
}

const secret = { state: 'unset', hint: null, locked: false }
const text = (value = '') => ({ value, locked: false })
const SETTINGS = {
  timezone: { value: 'Asia/Taipei', locked: true },
  defaultProvider: 'umami',
  inject: { umami: true, goatcounter: false, cloudflare: false },
  umami: { apiUrl: text(), websiteId: text('site'), username: text(), apiKey: { state: 'env', hint: null, locked: true }, password: secret },
  goatcounter: { site: text(), apiKey: secret },
  cloudflare: { accountId: text(), siteTag: text(), apiToken: secret },
  providers: [
    { id: 'upstash', configured: false, missing: ['UPSTASH_REDIS_REST_URL'] },
    { id: 'goatcounter', configured: false, missing: ['GOATCOUNTER_SITE'] },
    { id: 'cloudflare', configured: false, missing: ['CLOUDFLARE_ACCOUNT_ID'] },
    { id: 'umami', configured: true, missing: [] },
  ],
}

async function hasSession(context: BrowserContext, request: Request): Promise<boolean> {
  const cookie = await cookieHeader(context, request)
  return (cookie ?? '').includes('stats_session=test-token')
}

async function installManageApi(page: Page) {
  const context = page.context()
  await page.route('**/api/stats/session', async (route) => {
    if (!(await hasSession(context, route.request()))) {
      await route.fulfill({ status: 401, json: { error: 'Missing token' } })
      return
    }
    await route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/stats/auth', async (route) => {
    await page.context().addCookies([
      {
        name: 'stats_session',
        value: 'test-token',
        url: 'http://localhost:4173/api',
        httpOnly: true,
        sameSite: 'Strict',
      },
    ])
    await route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/stats/data**', async (route) => {
    await route.fulfill({ json: DATA })
  })
  await page.route('**/api/stats/visitors**', async (route) => {
    await route.fulfill({ json: VISITORS })
  })
  await page.route('**/api/stats/settings**', async (route) => {
    await route.fulfill({ json: SETTINGS })
  })
}

test.describe('Manage accessibility (axe-core)', () => {
  test('login page has no a11y violations', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem('theme', 'light')
    })
    await page.goto('/manage')
    await expect(page.getByRole('heading', { name: 'Admin' })).toBeVisible()
    await waitForAnimations(page)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze()
    expect(results.violations).toEqual([])
  })

  test('dashboard overview has no a11y violations', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem('theme', 'light')
    })
    await installManageApi(page)
    await page.goto('/manage')
    await page.getByLabel('Password', { exact: true }).fill('correct')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('tab', { name: 'Overview', selected: true })).toBeVisible()
    await waitForAnimations(page)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze()
    expect(results.violations).toEqual([])
  })
})
