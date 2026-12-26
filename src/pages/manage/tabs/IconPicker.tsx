import { useEffect, useId, useRef, useState } from 'react'
import { useManageCopy } from '../../../manage/useManageCopy'
import { SocialIcon } from '../../../SocialIcon'
import type { IconRecord } from '../../../icons/catalog'

type Catalog = typeof import('../../../icons/catalog')

const EXIT_MS = 120

export function IconPicker({
  url,
  iconSlug,
  iconPath,
  onChange,
}: {
  url: string
  iconSlug: string
  iconPath?: string
  onChange: (iconSlug: string) => void
}) {
  const { t } = useManageCopy()
  const dialogId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [query, setQuery] = useState('')
  const closeTimer = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    void import('../../../icons/catalog')
      .then((mod) => {
        if (!cancelled) setCatalog(mod)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (closeTimer.current != null) window.clearTimeout(closeTimer.current)
    }
  }, [])

  useEffect(() => {
    const node = dialogRef.current
    if (!open || !node) return undefined
    node.showModal()
    return () => {
      if (node.open) node.close()
    }
  }, [open])

  function closeDialog() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setOpen(false)
      setClosing(false)
      return
    }
    setClosing(true)
    closeTimer.current = window.setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, EXIT_MS)
  }

  const manual = iconSlug.trim().length > 0
  const slug = catalog ? (manual ? catalog.canonicalSlug(iconSlug) : catalog.resolveIconSlug(url)) : null
  const path = (slug ? catalog?.iconBySlug(slug)?.path : undefined) ?? iconPath
  const results = catalog ? catalog.searchIcons(query) : []

  return (
    <div className="manage-icon-row">
      <span className="manage-icon-preview">
        <SocialIcon path={path} />
      </span>
      <span className="manage-hint">{manual ? t('manageIconManual') : t('manageIconAuto')}</span>
      <button
        type="button"
        className="manage-btn"
        onClick={() => {
          setQuery('')
          setClosing(false)
          setOpen(true)
        }}
      >
        {t('manageIconSearch')}
      </button>
      {manual ? (
        <button type="button" className="manage-btn-ghost" onClick={() => onChange('')}>
          {t('manageIconReset')}
        </button>
      ) : null}
      {open ? (
        <dialog
          ref={dialogRef}
          aria-labelledby={dialogId}
          className="manage-dialog"
          data-closing={closing ? 'true' : undefined}
          onCancel={(event) => {
            event.preventDefault()
            closeDialog()
          }}
        >
          <h3 id={dialogId} className="manage-dialog-title">
            {t('manageIconSearch')}
          </h3>
          <input
            autoFocus
            aria-label={t('manageIconSearch')}
            className="manage-field"
            value={query}
            placeholder={t('manageIconSearch')}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="manage-dialog-list" role="listbox" aria-labelledby={dialogId}>
            {results.map((icon: IconRecord) => (
              <button
                key={icon.slug}
                type="button"
                role="option"
                aria-selected={icon.slug === iconSlug}
                className="manage-dialog-option"
                onClick={() => {
                  onChange(icon.slug)
                  closeDialog()
                }}
              >
                <SocialIcon path={icon.path} />
                <span>{icon.title}</span>
                <span className="manage-mono manage-hint">{icon.slug}</span>
              </button>
            ))}
          </div>
        </dialog>
      ) : null}
    </div>
  )
}
