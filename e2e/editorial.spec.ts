import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const seed = JSON.parse(
  readFileSync(new URL('../public/siteConfig.json', import.meta.url), 'utf8')
) as {
  site: { name: string; domain: string }
  profile: { avatar: string }
  socials: Array<{ id: string; label: string; url: string; iconPath: string }>
  i18n: unknown
}

async function resetStorage(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForLoadState('domcontentloaded')
}

test.describe('editorial layout', () => {
  test.beforeEach(async ({ page }) => {
    await resetStorage(page)
  })

  test('desktop light tokens, type, and an immediately visible title', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const shell = page.locator('.shell')
    const shellBox = await shell.boundingBox()
    expect(shellBox?.width ?? 0).toBeLessThanOrEqual(620)
    const avatar = await page.locator('.avatar').boundingBox()
    expect(avatar?.width ?? 0).toBeCloseTo(72, 0)
    await expect(page.locator('h1')).toHaveCSS('font-weight', '600')
    await expect(page.locator('h1')).toHaveCSS('font-style', 'normal')
    await expect(page.locator('h1')).toHaveCSS('opacity', '1')
    const font = await page
      .locator('h1')
      .evaluate((element) => getComputedStyle(element).fontFamily)
    expect(font.toLowerCase()).toContain('ibm plex serif')
    const background = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    )
    expect(background).toBe('rgb(247, 247, 245)')
    await expect(page.locator('.blur-3xl')).toHaveCount(0)
    await expect(page.getByText('Link Page', { exact: true })).toHaveCount(0)
  })

  test('dark mode uses the editorial background', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('theme', 'dark'))
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    const background = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    )
    expect(background).toBe('rgb(17, 17, 16)')
  })

  test('mobile keeps a 44px icon-only copy control', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const avatar = await page.locator('.avatar').boundingBox()
    expect(avatar?.width ?? 0).toBeCloseTo(62, 0)
    const copy = await page.locator('.copy-button').first().boundingBox()
    expect(Math.round(copy?.width ?? 0)).toBeGreaterThanOrEqual(44)
    expect(Math.round(copy?.height ?? 0)).toBeGreaterThanOrEqual(44)
    await expect(page.locator('.copy-label').first()).toBeHidden()
    await expect(
      page.getByRole('button', { name: /Copy GitHub/i })
    ).toBeVisible()
  })

  test('a 320px row keeps the actions inside the viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const actions = await page.locator('.link-actions').first().boundingBox()
    expect((actions?.x ?? 0) + (actions?.width ?? 0)).toBeLessThanOrEqual(320)
  })

  test('keyboard tab stops on the link and the copy button only', async ({
    page,
  }) => {
    await page.locator('body').focus()
    await page.keyboard.press('Tab')
    await expect(
      page.getByRole('link', { name: /skip to content/i })
    ).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: /language/i })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('switch')).toBeFocused()

    const links = page.locator('#social-links a')
    const copies = page.locator('#social-links .copy-button')
    await expect(links).toHaveCount(6)
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press('Tab')
      await expect(links.nth(index)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(copies.nth(index)).toBeFocused()
    }
  })

  test('language menu supports arrows, home, end, escape, and an outside click', async ({
    page,
  }) => {
    const trigger = page.getByRole('button', { name: /language/i })
    await trigger.focus()
    await page.keyboard.press('ArrowDown')
    const listbox = page.getByRole('listbox')
    await expect(listbox).toBeVisible()
    await page.keyboard.press('End')
    const lastId = await trigger.getAttribute('aria-activedescendant')
    expect(lastId).toBeTruthy()
    await expect(listbox).not.toHaveAttribute('aria-activedescendant')
    await expect(page.locator(`[id="${lastId}"]`)).toContainText('正體中文')
    await page.keyboard.press('Home')
    const firstId = await trigger.getAttribute('aria-activedescendant')
    await expect(page.locator(`[id="${firstId}"]`)).toContainText('English')
    await page.keyboard.press('ArrowDown')
    const nextId = await trigger.getAttribute('aria-activedescendant')
    expect(nextId).not.toBe(firstId)
    await page.keyboard.press('Escape')
    await expect(listbox).toBeHidden()
    await expect(trigger).toBeFocused()
    await expect(
      page.getByRole('heading', { name: "Hi, I'm Wang" })
    ).toBeVisible()

    await trigger.click()
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.locator('h1').click()
    await expect(page.getByRole('listbox')).toBeHidden()
  })

  test('an opened language option uses lang-option and a 44px target', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: /language/i }).click()
    const menu = page.getByRole('listbox')
    await expect(menu).toBeVisible()
    await expect(menu).not.toHaveAttribute('data-closed')
    const options = page.getByRole('option')
    await expect(options).toHaveCount(3)
    for (let index = 0; index < 3; index += 1) {
      const option = options.nth(index)
      await expect(option).toHaveClass(/(?:^|\s)lang-option(?:\s|$)/)
      const tokens = await option.evaluate((element) => [...element.classList])
      expect(tokens).toContain('lang-option')
      expect(tokens.every((token) => !token.includes('lang-optionis-'))).toBe(
        true
      )
      await expect(option).toHaveCSS('min-height', '44px')
      await expect
        .poll(async () => {
          const box = await option.boundingBox()
          return Math.round(box?.height ?? 0)
        })
        .toBeGreaterThanOrEqual(44)
    }
    await expect(page.getByRole('option', { name: 'English' })).toHaveClass(
      /(?:^|\s)is-selected(?:\s|$)/
    )
    await expect(page.getByRole('option', { name: 'English' })).toHaveClass(
      /(?:^|\s)is-active(?:\s|$)/
    )
  })

  test('rapid language clicks stay interruptible', async ({ page }) => {
    const clickLanguage = () =>
      page.evaluate((times) => {
        const button = document.querySelector('.lang-button')
        if (!(button instanceof HTMLButtonElement))
          throw new Error('missing language button')
        for (let index = 0; index < times; index += 1) button.click()
      }, 1)

    await page.evaluate(() => {
      const button = document.querySelector('.lang-button')
      if (!(button instanceof HTMLButtonElement))
        throw new Error('missing language button')
      button.click()
      button.click()
      button.click()
    })
    await expect(page.getByRole('option', { name: 'English' })).toBeVisible()
    await clickLanguage()
    await expect(page.getByRole('option', { name: 'English' })).toHaveCount(0)
    await page.evaluate(() => {
      const button = document.querySelector('.lang-button')
      if (!(button instanceof HTMLButtonElement))
        throw new Error('missing language button')
      button.click()
      button.click()
    })
    await expect(page.getByRole('option', { name: 'English' })).toHaveCount(0)
  })

  test('rapid copy clicks keep the latest feedback and then revert', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions')
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const github = page
      .locator('#social-links .link-row')
      .filter({ hasText: 'GitHub' })
      .locator('.copy-button')
    await github.click()
    await expect(github.locator('.copy-label')).toHaveText('Copied')
    await page.waitForTimeout(1200)
    await github.click()
    await page.waitForTimeout(1000)
    await expect(github.locator('.copy-label')).toHaveText('Copied')
    await expect(github.locator('.copy-label')).toHaveText('Copy', {
      timeout: 2500,
    })
  })

  test('reduced motion keeps color and drops movement', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await page.locator('.link-row').first().hover()
    const arrow = await page
      .locator('.ext-arrow')
      .first()
      .evaluate((element) => getComputedStyle(element).transform)
    expect(arrow).toBe('none')
    const press = await page
      .locator('.theme-button')
      .evaluate((element) => getComputedStyle(element).transitionProperty)
    expect(press).not.toContain('transform')

    await page.getByRole('button', { name: /language/i }).click()
    const menu = await page.locator('.lang-menu').evaluate((element) => ({
      transform: getComputedStyle(element).transform,
      transition: getComputedStyle(element).transitionProperty,
    }))
    expect(menu.transform).toBe('none')
    expect(menu.transition).toContain('opacity')
  })

  test('a fine pointer moves only the external arrow', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.reload()
    const before = await page
      .locator('.link-row')
      .first()
      .evaluate((element) => getComputedStyle(element).transform)
    await page.locator('.link-row').first().hover()
    const row = await page
      .locator('.link-row')
      .first()
      .evaluate((element) => getComputedStyle(element).transform)
    const arrow = await page
      .locator('.ext-arrow')
      .first()
      .evaluate((element) => getComputedStyle(element).transform)
    expect(row).toBe(before)
    expect(arrow).not.toBe('none')
  })

  test('Traditional Chinese and Russian copy stay on the page', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /language/i }).click()
    await page.getByRole('option', { name: '正體中文' }).click()
    await expect(
      page.getByRole('heading', { name: '嗨，我是 Wang' })
    ).toBeVisible()
    await expect(page.getByText('6 個連結')).toBeVisible()

    await page.getByRole('button', { name: /語言/ }).click()
    await page.getByRole('option', { name: 'Русский' }).click()
    await expect(
      page.getByRole('heading', { name: 'Привет, я Wang' })
    ).toBeVisible()
    await expect(page.getByText('6 профилей')).toBeVisible()
  })
})

test.describe('editorial edge content', () => {
  test('long bio and long handle do not push the actions off screen', async ({
    page,
  }) => {
    const intro = 'A very long introduction. '.repeat(12)
    const url = `https://example.com/${'segment/'.repeat(12)}end`
    await page.route('**/api/site-config**', async (route) => {
      await route.fulfill({
        json: {
          ...seed,
          version: 4,
          ogImagePath: '/api/og',
          i18n: {
            ...(seed.i18n as object),
            texts: {
              ...(
                seed.i18n as { texts: Record<string, Record<string, string>> }
              ).texts,
              en: {
                ...(seed.i18n as { texts: { en: Record<string, string> } })
                  .texts.en,
                intro,
              },
            },
          },
          socials: [{ ...seed.socials[0], url }],
        },
      })
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/')
    await expect(page.locator('.bio')).toContainText(
      'A very long introduction.'
    )
    const actions = await page.locator('.link-actions').boundingBox()
    expect((actions?.x ?? 0) + (actions?.width ?? 0)).toBeLessThanOrEqual(320)
    const handle = page.locator('.link-handle')
    await expect(handle).toBeVisible()
    const overflow = await handle.evaluate(
      (element) => element.scrollWidth - element.clientWidth
    )
    expect(overflow).toBeGreaterThan(0)
  })

  test('an empty saved list keeps the header and footer', async ({ page }) => {
    await page.route('**/api/site-config**', async (route) => {
      await route.fulfill({
        json: { ...seed, socials: [], version: 3, ogImagePath: '/api/og' },
      })
    })
    await page.goto('/')
    await expect(page.getByText('No links yet.')).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Links & socials' })
    ).toBeVisible()
    await expect(page.locator('.author')).toHaveText('Han-che Wang')
  })

  test('a failed reload of an empty list shows an inline retry', async ({
    page,
  }) => {
    let failed = false
    await page.route('**/api/site-config**', async (route) => {
      if (!failed) {
        await route.fulfill({
          json: { ...seed, socials: [], version: 3, ogImagePath: '/api/og' },
        })
        return
      }
      await route.fulfill({ status: 503, json: { error: 'down' } })
    })
    await page.goto('/')
    await expect(page.getByText('No links yet.')).toBeVisible()
    failed = true
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByRole('alert')).toHaveText("Couldn't load links.")
    await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
