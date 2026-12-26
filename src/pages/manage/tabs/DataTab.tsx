import { useManageCopy } from '../../../manage/useManageCopy'
import type { SiteDraft } from '../useSiteDraft'

export function DataTab({ draft }: { draft: SiteDraft }) {
  const { t } = useManageCopy()

  return (
    <section>
      <div className="manage-section-head">
        <h2 className="manage-heading">{t('manageTabData')}</h2>
      </div>
      <div className="manage-panel manage-panel-pad">
        <p className="manage-note">{t('manageRedeploy')}</p>
        {draft.status ? <p className="manage-status">{draft.status}</p> : null}
        <div className="manage-head-actions">
          <button type="button" className="manage-btn" onClick={draft.resetSeed}>
            {t('manageReset')}
          </button>
          <button type="button" className="manage-btn" onClick={draft.exportJson}>
            {t('manageExport')}
          </button>
        </div>
      </div>
    </section>
  )
}
