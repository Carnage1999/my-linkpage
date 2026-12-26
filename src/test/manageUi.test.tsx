import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { manageCopy } from '../manage/copy'
import { setUiLanguage } from '../i18n/language'
import { LinksTab } from '../pages/manage/tabs/LinksTab'
import { ManagePage } from '../pages/manage/ManagePage'
import { useSiteDraft } from '../pages/manage/useSiteDraft'
import type { SettingsView } from '../../api/stats/_settings'
import { useState } from 'react'

const field = { value: '', locked: false }
const secret = { state: 'unset' as const, hint: null, locked: false }
const SETTINGS = {
  timezone: { value: 'Asia/Taipei', locked: false },
  defaultProvider: null,
  inject: { umami: true, goatcounter: true, cloudflare: true },
  umami: { apiUrl: field, websiteId: field, username: field, apiKey: secret, password: secret },
  goatcounter: { site: field, apiKey: secret },
  cloudflare: { accountId: field, siteTag: field, apiToken: secret },
  providers: [],
} as SettingsView

function renderLogin() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/api/stats/session')) {
        return { ok: false, status: 401, json: async () => ({ error: 'Missing token' }) }
      }
      if (String(url).includes('/api/site-config')) {
        return { ok: false, status: 404, json: async () => ({}) }
      }
      return { ok: false, status: 404, json: async () => ({}) }
    }),
  )
  return render(
    <MemoryRouter>
      <ManagePage />
    </MemoryRouter>,
  )
}

function Editor() {
  const [settings] = useState(SETTINGS)
  const draft = useSiteDraft('token', settings)
  return <LinksTab draft={draft} />
}

describe('manage copy', () => {
  it('keeps the same keys in English, Russian, and Traditional Chinese', () => {
    const keys = Object.keys(manageCopy.en).sort()
    expect(Object.keys(manageCopy.ru).sort()).toEqual(keys)
    expect(Object.keys(manageCopy['zh-TW']).sort()).toEqual(keys)
  })
})

describe('manage login', () => {
  it('shows the password without changing the submitted value', async () => {
    const user = userEvent.setup()
    renderLogin()
    const password = await screen.findByLabelText('Password')
    await user.type(password, 'secret-value')
    expect(password).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(password).toHaveValue('secret-value')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
    expect(password).toHaveValue('secret-value')
  })

  it('writes only localStorage.theme when the theme is toggled', async () => {
    const user = userEvent.setup()
    localStorage.setItem('theme', 'light')
    renderLogin()
    await screen.findByLabelText('Password')
    await user.click(screen.getByRole('button', { name: 'Dark mode' }))
    expect(localStorage.getItem('theme')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('stats_session')).toBeNull()
  })

  it('renders the login title in Russian and Traditional Chinese', async () => {
    setUiLanguage('ru')
    const first = renderLogin()
    expect(await screen.findByRole('heading', { name: 'Админка' })).toBeInTheDocument()
    first.unmount()
    setUiLanguage('zh-TW')
    renderLogin()
    expect(await screen.findByRole('heading', { name: '管理' })).toBeInTheDocument()
  })
})

describe('links tab', () => {
  it('asks for inline confirmation before removing a draft row', async () => {
    const user = userEvent.setup()
    setUiLanguage('en')
    render(<Editor />)
    const firstId = screen.getAllByLabelText('Id')[0]
    expect(firstId).toHaveValue('github')
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    expect(screen.getByText('Delete this link?')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Id')[0]).toHaveValue('github')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('Delete this link?')).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    expect(screen.getAllByLabelText('Id')[0]).not.toHaveValue('github')
  })

  it('disables the first move-up and last move-down controls', () => {
    setUiLanguage('en')
    render(<Editor />)
    expect(screen.getAllByRole('button', { name: 'Move up' })[0]).toBeDisabled()
    const downs = screen.getAllByRole('button', { name: 'Move down' })
    expect(downs[downs.length - 1]).toBeDisabled()
  })
})
