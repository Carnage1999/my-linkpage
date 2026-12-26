import { useEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'theme'

function readDark(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark') return true
    if (saved === 'light') return false
  } catch {
    /* storage can be blocked */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function useManageTheme() {
  const [dark, setDark] = useState(readDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  function toggle() {
    const next = !dark
    setDark(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light')
    } catch {
      /* storage can be blocked */
    }
  }

  return { dark, toggle }
}
