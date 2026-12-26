import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import {
  replaceSiteConfig,
  retrySiteConfig,
  useSiteConfig,
} from '../hooks/useSiteConfig'

const emptyConfig = {
  site: { name: 'Han-che Wang', domain: 'link.w1999.me' },
  profile: { avatar: '/avatar.jpg' },
  socials: [],
  version: 1,
}

describe('editorial states', () => {
  it('shows compact handles and keeps two controls in each row', async () => {
    render(<App />)
    expect(await screen.findByText('github.com/Carnage1999')).toBeInTheDocument()
    expect(screen.getByText('x.com/wang_hanzhe')).toBeInTheDocument()
    expect(screen.queryByText('About me')).not.toBeInTheDocument()
    expect(screen.getByText('6 profiles')).toBeInTheDocument()
    expect(screen.getByText('link.w1999.me')).toBeInTheDocument()

    const list = screen.getByRole('list', { name: 'Links & socials' })
    const row = within(list).getAllByRole('listitem')[0]
    expect(row).toBeDefined()
    if (!row) return
    expect(within(row).getAllByRole('link')).toHaveLength(1)
    expect(within(row).getAllByRole('button')).toHaveLength(1)
    expect(row.querySelector('[tabindex="0"]')).toBeNull()
  })

  it('restarts the copied state when the same link is copied again', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      writable: true,
      configurable: true,
    })
    render(<App />)
    const copyGithub = await screen.findByRole('button', {
      name: /Copy GitHub/i,
    })
    vi.useFakeTimers()
    try {
      await act(async () => {
        fireEvent.click(copyGithub)
      })
      expect(within(copyGithub).getByText('Copied')).toBeInTheDocument()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      await act(async () => {
        fireEvent.click(copyGithub)
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      expect(within(copyGithub).getByText('Copied')).toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(700)
      })
      expect(within(copyGithub).getByText('Copy')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('clears the copied timer when the page unmounts', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      writable: true,
      configurable: true,
    })
    const { unmount } = render(<App />)
    const copyGithub = await screen.findByRole('button', {
      name: /Copy GitHub/i,
    })
    vi.useFakeTimers()
    const clearSpy = vi.spyOn(window, 'clearTimeout')
    try {
      await act(async () => {
        fireEvent.click(copyGithub)
      })
      expect(within(copyGithub).getByText('Copied')).toBeInTheDocument()
      const callsBeforeUnmount = clearSpy.mock.calls.length
      unmount()
      expect(clearSpy.mock.calls.length).toBeGreaterThan(callsBeforeUnmount)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1800)
      })
    } finally {
      clearSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('shows a static skeleton while an empty page reloads', () => {
    replaceSiteConfig(emptyConfig)
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined)),
    )
    render(<App />)
    expect(screen.getByText('No links yet.')).toBeInTheDocument()
    act(() => {
      retrySiteConfig()
    })
    expect(screen.getByText('Loading links')).toBeInTheDocument()
    expect(document.querySelectorAll('.skeleton-row')).toHaveLength(6)
    expect(document.querySelector('.skeleton-row')?.className).not.toMatch(/animate|shimmer/)
  })

  it('shows an empty list inside the same section', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify(emptyConfig), {
            status: 200,
            headers: { ETag: '"empty"' },
          }),
      ),
    )
    render(<App />)
    expect(await screen.findByText('No links yet.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Links & socials' })).toBeInTheDocument()
    expect(screen.getByText('0 profiles')).toBeInTheDocument()
    expect(document.querySelector('.author')).toHaveTextContent('Han-che Wang')
  })

  it('shows a reload control when an empty page cannot be read', async () => {
    replaceSiteConfig(emptyConfig)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'down' }), { status: 503 })),
    )
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load links.")
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the cached links when a failed read still has links', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'down' }), { status: 503 })),
    )
    const { result } = renderHook(() => useSiteConfig())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBeNull()
    expect(result.current.socials.length).toBeGreaterThan(0)
  })
})
