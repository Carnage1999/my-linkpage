import { readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page, type Request } from '@playwright/test'
import { cookieHeader } from './requestCookies'

const seed = JSON.parse(readFileSync('public/siteConfig.json', 'utf8')) as Record<string, unknown>

const DATA = {
  timezone: 'Asia/Taipei',
  days: 30,
  totals: { github: 9, retired: 4 },
  periodTotals: { github: 5, retired: 1 },
  previousPeriodTotals: { github: 2 },
  daily: [{ date: '2026-11-10', clicks: { github: 5 } }],
  configuredIds: ['github'],
  removed: [{ id: 'retired', total: 4, period: 1 }],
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
    { id: 'upstash', configured: false, missing: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'] },
    { id: 'goatcounter', configured: false, missing: ['GOATCOUNTER_SITE', 'GOATCOUNTER_API_KEY'] },
    { id: 'cloudflare', configured: false, missing: ['CLOUDFLARE_ACCOUNT_ID'] },
    { id: 'umami', configured: true, missing: [] },
  ],
}

async function hasSession(context: BrowserContext, request: Request): Promise<boolean> {
  const cookie = await cookieHeader(context, request)
  return (cookie ?? '').includes('stats_session=test-token')
}

async function installApi(page: Page, dataStatus = 200) {
  const context = page.context()
  await page.route('**/api/stats/session', async (route) => {
    if (!(await hasSession(context, route.request()))) {
      await route.fulfill({ status: 401, json: { error: 'Missing token' } })
      return
    }
    await route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/stats/logout', async (route) => {
    await page.context().clearCookies()
    await route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/stats/auth', async (route) => {
    const body = route.request().postDataJSON() as { password?: string }
    if (body.password === 'correct') {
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
      return
    }
    await route.fulfill({ status: 401, json: { error: 'Invalid password' } })
  })
  await page.route('**/api/stats/data**', async (route) => {
    if (!(await hasSession(context, route.request()))) {
      await route.fulfill({ status: 401, json: { error: 'Invalid or expired token' } })
      return
    }
    await route.fulfill({ status: dataStatus, json: dataStatus === 200 ? DATA : { error: 'Invalid or expired token' } })
  })
  await page.route('**/api/stats/visitors**', async (route) => {
    if (!(await hasSession(context, route.request()))) {
      await route.fulfill({ status: 401, json: { error: 'Invalid or expired token' } })
      return
    }
    await route.fulfill({ json: VISITORS })
  })
  await page.route('**/api/stats/settings**', async (route) => {
    if (!(await hasSession(context, route.request()))) {
      await route.fulfill({ status: 401, json: { error: 'Invalid or expired token' } })
      return
    }
    await route.fulfill({ json: SETTINGS })
  })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'en')
    localStorage.setItem('theme', 'light')
  })
})

test('shows the login form only at /manage', async ({ page }) => {
  await page.goto('/manage')
  await expect(page.getByRole('heading', { name: 'Admin' })).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')

  await page.goto('/stats')
  await expect(page.getByLabel('Password')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Admin' })).toHaveCount(0)
})

test('logs in with the mocked API and shows Redis beside Umami', async ({ page }) => {
  await installApi(page)
  await page.goto('/manage')
  await page.getByLabel('Password').fill('wrong')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('That password is incorrect.')).toBeVisible()

  await page.getByLabel('Password').fill('correct')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Clicks this period')).toBeVisible()
  await expect(page.getByText('Redis counts clicks that reach this server')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Redis' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Umami' })).toBeVisible()
  await expect(page.getByText('GitHub', { exact: true })).toBeVisible()
  await expect(page.getByText('retired')).toBeVisible()
  await expect(page.getByText('Referrers')).toBeVisible()
  await expect(page.getByText('github.com')).toBeVisible()
})

test('opens each section from the tab bar and keeps unsaved edits', async ({ page }) => {
  await installApi(page)
  await page.goto('/manage')
  await page.getByLabel('Password').fill('correct')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('tab', { name: 'Overview', selected: true })).toBeVisible()
  await expect(page.getByText('Clicks this period')).toBeVisible()

  await page.getByRole('tab', { name: 'Site' }).click()
  await expect(page).toHaveURL(/tab=site/)
  await expect(page.getByLabel('Display name')).toBeVisible()
  await expect(page.getByText('Clicks this period')).toHaveCount(0)
  await page.getByLabel('Display name').fill('Changed name')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('tab', { name: 'Links' }).click()
  await expect(page.getByLabel('Display name')).toHaveValue('Changed name')

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('tab', { name: 'Links' }).click()
  await expect(page).toHaveURL(/tab=links/)
  await expect(page.getByLabel('url').first()).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('tab', { name: 'Languages' }).click()
  await expect(page).toHaveURL(/tab=languages/)
  await expect(page.getByRole('checkbox', { name: /Detect the browser language/ })).toBeChecked()
  await expect(page.getByLabel('Heading')).toHaveValue("Hi, I'm Wang")

  await page.goto('/manage?tab=analytics')
  await expect(page.getByRole('tab', { name: 'Analytics', selected: true })).toBeVisible()
  await expect(page.getByText('Providers')).toBeVisible()

  await page.goto('/manage?tab=data')
  await expect(page.getByRole('button', { name: 'Export JSON' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset to seed' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Import seed' })).toHaveCount(0)
})

test('renders the dashboard without page or console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await installApi(page)
  await page.route('**/api/site-config**', async (route) => {
    await route.fulfill({ json: seed })
  })
  await page.route('**/api/stats/check', async (route) => {
    await route.fulfill({ json: { enabled: true } })
  })
  await page.context().addCookies([
    {
      name: 'stats_session',
      value: 'test-token',
      url: 'http://localhost:4173/api',
      httpOnly: true,
      sameSite: 'Strict',
    },
  ])
  await page.goto('/manage')
  await expect(page.getByRole('tab', { name: 'Overview', selected: true })).toBeVisible()
  await expect(page.getByText('Clicks this period')).toBeVisible()
  expect(errors).toEqual([])
})

test('returns to the login form when the session is rejected', async ({ page }) => {
  await installApi(page, 401)
  await page.goto('/manage')
  await page.getByLabel('Password').fill('correct')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page.getByText('Clicks this period')).toHaveCount(0)
})
