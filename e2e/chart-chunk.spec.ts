import { expect, test } from '@playwright/test'

test('the homepage does not request the chart chunk', async ({ page }) => {
  const requested: string[] = []
  page.on('request', (request) => requested.push(new URL(request.url()).pathname))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: "Hi, I'm Wang" })).toBeVisible()
  expect(requested.filter((path) => /recharts|victory-vendor|\/d3-/.test(path))).toEqual([])
})
