import { useState } from 'react'
import { useManageCopy } from '../../../manage/useManageCopy'
import { ManageDownIcon, ManageUpIcon } from '../icons'
import { fieldClass, type SiteDraft } from '../useSiteDraft'
import { IconPicker } from './IconPicker'

export function LinksTab({ draft }: { draft: SiteDraft }) {
  const { t } = useManageCopy()
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  function addLink() {
    draft.setRows([
      ...draft.rows,
      { key: `new-${draft.rows.length}-${Date.now()}`, originalId: '', id: '', label: '', url: 'https://', iconSlug: '' },
    ])
  }

  return (
    <section>
      <div className="manage-section-head">
        <h2 className="manage-heading">{t('manageTabLinks')}</h2>
        <button type="button" className="manage-btn" onClick={addLink}>
          {t('manageAddLink')}
        </button>
      </div>

      {draft.rows.length === 0 ? (
        <div className="manage-panel manage-panel-pad">
          <p className="manage-empty">{t('manageEmptyLinks')}</p>
          <div className="manage-savebar">
            <span />
            <button type="button" className="manage-btn" onClick={addLink}>
              {t('manageAddLink')}
            </button>
          </div>
        </div>
      ) : (
        <div className="manage-panel">
          {draft.rows.map((row, index) => (
            <div key={row.key} className="manage-link-row">
              <div className="manage-link-fields">
                <label className="manage-label">
                  {t('manageLinkId')}
                  <input
                    className={`${fieldClass} manage-mono`}
                    value={row.id}
                    onChange={(event) => draft.updateRow(row.key, { id: event.target.value })}
                  />
                </label>
                <label className="manage-label">
                  {t('manageLinkLabel')}
                  <input
                    className={fieldClass}
                    value={row.label}
                    onChange={(event) => draft.updateRow(row.key, { label: event.target.value })}
                  />
                </label>
                <label className="manage-label">
                  {t('manageLinkUrl')}
                  <input
                    className={`${fieldClass} manage-mono`}
                    value={row.url}
                    onChange={(event) => draft.updateRow(row.key, { url: event.target.value })}
                  />
                </label>
              </div>
              <div className="manage-link-actions">
                <IconPicker
                  url={row.url}
                  iconSlug={row.iconSlug}
                  iconPath={row.iconPath}
                  onChange={(iconSlug) => draft.updateRow(row.key, { iconSlug })}
                />
                <button
                  type="button"
                  className="manage-icon-btn"
                  onClick={() => draft.move(index, -1)}
                  disabled={index === 0}
                  aria-label={t('manageMoveUp')}
                >
                  <ManageUpIcon />
                </button>
                <button
                  type="button"
                  className="manage-icon-btn"
                  onClick={() => draft.move(index, 1)}
                  disabled={index === draft.rows.length - 1}
                  aria-label={t('manageMoveDown')}
                >
                  <ManageDownIcon />
                </button>
                {pendingDelete === row.key ? (
                  <div className="manage-delete-confirm">
                    <span>{t('manageDeletePrompt')}</span>
                    <button
                      type="button"
                      className="manage-btn"
                      onClick={() => {
                        draft.setRows(draft.rows.filter((item) => item.key !== row.key))
                        setPendingDelete(null)
                      }}
                    >
                      {t('manageConfirmDelete')}
                    </button>
                    <button type="button" className="manage-btn-ghost" onClick={() => setPendingDelete(null)}>
                      {t('manageCancel')}
                    </button>
                  </div>
                ) : (
                  <button type="button" className="manage-btn-ghost" onClick={() => setPendingDelete(row.key)}>
                    {t('manageDelete')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="manage-savebar">
        <p className="manage-status">{draft.status}</p>
        <button
          type="button"
          className="manage-btn-primary"
          disabled={draft.saving || !draft.ready}
          onClick={() => draft.save()}
        >
          {draft.saving ? t('manageSaving') : t('manageSave')}
        </button>
      </div>
    </section>
  )
}
