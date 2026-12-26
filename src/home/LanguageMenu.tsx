import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { CheckIcon, ChevronIcon, GlobeIcon } from './icons'
import type { HomepageLanguage } from '../i18n/homepage'

const LEAVE_MS = 120

export function LanguageMenu({
  languages,
  value,
  label,
  onChange,
}: {
  languages: readonly HomepageLanguage[]
  value: string
  label: string
  onChange: (code: string) => void
}) {
  const active =
    languages.find((language) => language.code === value) ?? languages[0]
  const selectedIndex = Math.max(
    0,
    languages.findIndex((language) => language.code === value)
  )
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(false)
  const [present, setPresent] = useState(false)
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const frameRef = useRef<number | null>(null)
  const leaveRef = useRef<number | null>(null)
  const openRef = useRef(false)
  const menuId = useId()

  const clearMotion = useCallback(() => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    if (leaveRef.current !== null) {
      window.clearTimeout(leaveRef.current)
      leaveRef.current = null
    }
  }, [])

  const commitOpen = useCallback((next: boolean) => {
    openRef.current = next
    setOpen(next)
    clearMotion()
    if (next) {
      setPresent(true)
      setShown(false)
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null
        setShown(true)
      })
      return
    }
    setShown(false)
    leaveRef.current = window.setTimeout(() => {
      leaveRef.current = null
      setPresent(false)
    }, LEAVE_MS)
  }, [clearMotion])

  useEffect(
    () => () => {
      if (frameRef.current !== null)
        window.cancelAnimationFrame(frameRef.current)
      if (leaveRef.current !== null) window.clearTimeout(leaveRef.current)
    },
    []
  )

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (rootRef.current?.contains(target)) return
      commitOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [commitOpen, open])

  if (!active) return null

  const activeOption = languages[activeIndex] ?? active
  const activeOptionId = `${menuId}-${activeOption.code}`

  const openMenu = () => {
    setActiveIndex(selectedIndex)
    commitOpen(true)
  }

  const closeMenu = () => {
    commitOpen(false)
    buttonRef.current?.focus()
  }

  const toggleMenu = () => {
    setActiveIndex(selectedIndex)
    commitOpen(!openRef.current)
  }

  const selectAt = (index: number) => {
    const language = languages[index]
    if (!language) return
    onChange(language.code)
    commitOpen(false)
    buttonRef.current?.focus()
  }

  const moveActive = (next: number) => {
    const last = languages.length - 1
    setActiveIndex(Math.min(last, Math.max(0, next)))
  }

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) openMenu()
      else moveActive(activeIndex + 1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) openMenu()
      else moveActive(activeIndex - 1)
      return
    }
    if (event.key === 'Home') {
      if (!open) return
      event.preventDefault()
      moveActive(0)
      return
    }
    if (event.key === 'End') {
      if (!open) return
      event.preventDefault()
      moveActive(languages.length - 1)
      return
    }
    if (event.key === 'Escape') {
      if (!open) return
      event.preventDefault()
      closeMenu()
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) openMenu()
      else selectAt(activeIndex)
    }
  }

  return (
    <div className="lang" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="lang-button press"
        aria-label={`${label}: ${active.shortLabel}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={present ? menuId : undefined}
        aria-activedescendant={open ? activeOptionId : undefined}
        onClick={toggleMenu}
        onKeyDown={onButtonKeyDown}
      >
        <GlobeIcon />
        <span>{active.shortLabel}</span>
        <ChevronIcon />
      </button>
      {present ? (
        <ul
          id={menuId}
          className="lang-menu"
          role="listbox"
          aria-label={label}
          data-closed={shown ? undefined : true}
          data-leave={open ? undefined : true}
          tabIndex={-1}
        >
          {languages.map((language, index) => {
            const selected = language.code === value
            return (
              <li
                key={language.code}
                id={`${menuId}-${language.code}`}
                role="option"
                aria-selected={selected}
                className={[
                  'lang-option',
                  index === activeIndex && 'is-active',
                  selected && 'is-selected',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectAt(index)}
              >
                <span>{language.label}</span>
                {selected ? (
                  <CheckIcon />
                ) : (
                  <span className="lang-check-slot" aria-hidden="true" />
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
