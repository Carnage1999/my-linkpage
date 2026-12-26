import { useEffect, useState } from 'react'
import { useManageCopy } from '../../manage/useManageCopy'
import type { AuthError } from '../../hooks/useStats'
import { useStatsAuth } from '../../hooks/useStats'
import { useSiteConfig } from '../../hooks/useSiteConfig'
import { Dashboard } from './Dashboard'
import { ManageEyeIcon, ManageEyeOffIcon } from './icons'
import { ThemeToggle } from './ThemeToggle'
import { useManageTheme } from './useManageTheme'
import './manage.css'

function useNoIndex(title: string) {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const previous = document.title
    document.title = title
    return () => {
      meta.remove()
      document.title = previous
    }
  }, [title])
}

function authMessage(error: AuthError, t: ReturnType<typeof useManageCopy>['t']): string | null {
  switch (error) {
    case 'bad-password':
      return t('manageBadPassword')
    case 'rate-limited':
      return t('manageRateLimited')
    case 'disabled':
      return t('manageDisabled')
    case 'network':
      return t('manageNetwork')
    case null:
      return null
    default: {
      const exhaustive: never = error
      return exhaustive
    }
  }
}

function LoginForm({
  onLogin,
  loading,
  error,
}: {
  onLogin: (password: string) => void
  loading: boolean
  error: AuthError
}) {
  const { t } = useManageCopy()
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const message = authMessage(error, t)

  return (
    <div className="manage-login">
      <header className="manage-login-bar">
        <a className="manage-domain" href="/">
          {t('manageBack')}
        </a>
        <ThemeToggle />
      </header>
      <main className="manage-login-main">
        <div className="manage-login-card">
          <h1 className="manage-login-title">{t('manageTitle')}</h1>
          <p className="manage-login-lead">{t('manageSubtitle')}</p>
          <form
            className="manage-login-form"
            onSubmit={(event) => {
              event.preventDefault()
              onLogin(password)
            }}
          >
            <div>
              <label className="manage-label" htmlFor="manage-password">
                {t('managePassword')}
              </label>
              <div className="manage-password">
                <input
                  id="manage-password"
                  className="manage-field"
                  type={visible ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="manage-password-toggle"
                  aria-label={visible ? t('manageHidePassword') : t('manageShowPassword')}
                  aria-pressed={visible}
                  onClick={() => setVisible((current) => !current)}
                >
                  {visible ? <ManageEyeOffIcon /> : <ManageEyeIcon />}
                </button>
              </div>
            </div>
            {message ? <p className="manage-danger">{message}</p> : null}
            <button type="submit" className="manage-btn-primary manage-submit" disabled={loading || !password}>
              {loading ? t('manageSigningIn') : t('manageSignIn')}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}

export function ManagePage() {
  const { t } = useManageCopy()
  useNoIndex(t('manageTitle'))
  useManageTheme()
  const { loading: configLoading } = useSiteConfig()
  const { token, checking, loading, error, login, logout, isAuthenticated } = useStatsAuth()

  if (configLoading || checking) {
    return (
      <main className="manage-page">
        <p className="manage-loading">{t('manageLoading')}</p>
      </main>
    )
  }

  if (!isAuthenticated || !token) {
    return <LoginForm onLogin={(password) => void login(password)} loading={loading} error={error} />
  }

  return <Dashboard token={token} logout={logout} />
}
