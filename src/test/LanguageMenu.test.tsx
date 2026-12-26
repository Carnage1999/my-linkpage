import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LanguageMenu } from '../home/LanguageMenu'
import { DEFAULT_HOMEPAGE_I18N } from '../i18n/homepage'

const languages = DEFAULT_HOMEPAGE_I18N.languages

function renderMenu(value = 'en') {
  const onChange = vi.fn()
  render(
    <LanguageMenu
      languages={languages}
      value={value}
      label="Language"
      onChange={onChange}
    />
  )
  return {
    onChange,
    trigger: screen.getByRole('button', { name: /Language/i }),
  }
}

function openMenu(trigger: HTMLElement) {
  fireEvent.click(trigger)
  return screen.getByRole('listbox')
}

function optionByName(name: string) {
  return screen.getByRole('option', { name })
}

describe('LanguageMenu', () => {
  it('keeps lang-option, is-active, and is-selected as separate class tokens', () => {
    const { trigger } = renderMenu()
    openMenu(trigger)

    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(3)
    for (const option of options) {
      expect(option.classList.contains('lang-option')).toBe(true)
      expect(option.className.split(/\s+/)).toContain('lang-option')
      expect(option.className).not.toMatch(/lang-optionis-/)
    }

    const english = optionByName('English')
    const russian = optionByName('Русский')
    expect(english.classList.contains('is-active')).toBe(true)
    expect(english.classList.contains('is-selected')).toBe(true)
    expect(russian.classList.contains('is-active')).toBe(false)
    expect(russian.classList.contains('is-selected')).toBe(false)

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(english.classList.contains('is-active')).toBe(false)
    expect(russian.classList.contains('is-active')).toBe(true)
    expect(english.classList.contains('is-selected')).toBe(true)

    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    expect(english.classList.contains('is-active')).toBe(true)
    expect(russian.classList.contains('is-active')).toBe(false)

    fireEvent.keyDown(trigger, { key: 'End' })
    expect(optionByName('正體中文').classList.contains('is-active')).toBe(true)
    expect(english.classList.contains('is-active')).toBe(false)

    fireEvent.keyDown(trigger, { key: 'Home' })
    expect(english.classList.contains('is-active')).toBe(true)
    expect(optionByName('正體中文').classList.contains('is-active')).toBe(false)
  })

  it('moves the active option with the keyboard and selects with Enter or Space', async () => {
    const { trigger, onChange } = renderMenu()
    trigger.focus()

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    await waitFor(() => {
      expect(screen.getByRole('listbox')).not.toHaveAttribute('data-closed')
    })
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      optionByName('English').id
    )
    expect(screen.getByRole('listbox')).not.toHaveAttribute(
      'aria-activedescendant'
    )

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      optionByName('Русский').id
    )

    fireEvent.keyDown(trigger, { key: 'End' })
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      optionByName('正體中文').id
    )

    fireEvent.keyDown(trigger, { key: 'Home' })
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      optionByName('English').id
    )

    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      optionByName('English').id
    )

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('ru')
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    fireEvent.keyDown(trigger, { key: ' ' })
    await waitFor(() => {
      expect(screen.getByRole('listbox')).not.toHaveAttribute('data-closed')
    })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: ' ' })
    expect(onChange).toHaveBeenCalledWith('ru')
  })

  it('closes on Escape and on an outside pointer press', async () => {
    const { trigger } = renderMenu()
    trigger.focus()
    openMenu(trigger)

    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(trigger).toHaveFocus()
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    openMenu(trigger)
    fireEvent.pointerDown(document.body)
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })
  })

  it('updates the active option when the pointer enters a row', () => {
    const { trigger } = renderMenu()
    openMenu(trigger)

    const russian = optionByName('Русский')
    fireEvent.mouseEnter(russian)
    expect(russian.classList.contains('is-active')).toBe(true)
    expect(optionByName('English').classList.contains('is-active')).toBe(false)
    expect(trigger).toHaveAttribute('aria-activedescendant', russian.id)
  })
})
