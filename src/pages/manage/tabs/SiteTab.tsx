import { useManageCopy } from '../../../manage/useManageCopy'
import publicImages from '../../../generated/public-images.json'
import { safeAvatarUrl } from '../../../lib/safeAvatarUrl'
import { fieldClass, type SiteDraft } from '../useSiteDraft'

export function SiteTab({ draft }: { draft: SiteDraft }) {
  const { t } = useManageCopy()
  const preview = safeAvatarUrl(draft.avatarUrl.trim() ? draft.avatarUrl : draft.avatarPath)

  return (
    <section>
      <div className="manage-section-head">
        <h2 className="manage-heading">{t('manageTabSite')}</h2>
      </div>
      <div className="manage-panel manage-panel-pad">
        <div className="manage-form-grid">
          <div>
            <label className="manage-label">
              {t('manageName')}
              <input className={fieldClass} value={draft.name} onChange={(event) => draft.patch({ name: event.target.value })} />
            </label>
            <p className="manage-hint">{t('manageDisplayNameHint')}</p>
          </div>
          <label className="manage-label">
            {t('manageDomain')}
            <input className={fieldClass} value={draft.domain} onChange={(event) => draft.patch({ domain: event.target.value })} />
          </label>
          <label className="manage-label">
            {t('manageHandle')}
            <input className={fieldClass} value={draft.handle} onChange={(event) => draft.patch({ handle: event.target.value })} />
          </label>
        </div>
        <div className="manage-block">
          <p className="manage-label">{t('manageAvatar')}</p>
          <div className="manage-avatar-row">
            <img src={preview} alt="" className="manage-avatar-preview" width={64} height={64} />
            <div className="manage-avatar-row">
              {publicImages.map((path) => (
                <label key={path} className="manage-avatar-choice">
                  <input
                    type="radio"
                    name="avatar"
                    aria-label={path}
                    checked={!draft.avatarUrl && draft.avatarPath === path}
                    onChange={() => draft.patch({ avatarPath: path, avatarUrl: '' })}
                  />
                  <img src={path} alt="" />
                </label>
              ))}
            </div>
          </div>
          <label className="manage-label">
            {t('manageAvatarCustom')}
            <input
              className={`${fieldClass} manage-mono`}
              value={draft.avatarUrl}
              placeholder="https://"
              onChange={(event) => draft.patch({ avatarUrl: event.target.value })}
            />
          </label>
        </div>
      </div>
      <div className="manage-savebar">
        <p className="manage-status">{draft.status}</p>
        <button type="button" className="manage-btn-primary" disabled={draft.saving || !draft.ready} onClick={() => draft.save()}>
          {draft.saving ? t('manageSaving') : t('manageSave')}
        </button>
      </div>
    </section>
  )
}
