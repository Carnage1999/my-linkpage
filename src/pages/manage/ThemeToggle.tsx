import { useManageCopy } from '../../manage/useManageCopy'
import { ManageMoonIcon, ManageSunIcon } from './icons'
import { useManageTheme } from './useManageTheme'

export function ThemeToggle() {
  const { t } = useManageCopy()
  const { dark, toggle } = useManageTheme()
  return (
    <button
      type="button"
      className="manage-theme"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? t('manageLightMode') : t('manageDarkMode')}
    >
      {dark ? <ManageMoonIcon /> : <ManageSunIcon />}
    </button>
  )
}
