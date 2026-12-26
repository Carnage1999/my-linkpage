import type { ReactNode } from 'react'

function ManageIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="manage-ui-icon" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

export function ManageSunIcon() {
  return (
    <ManageIcon>
      <circle cx="12" cy="12" r="3.25" />
      <path d="M12 3.5v1.75M12 18.75V20.5M20.5 12h-1.75M5.25 12H3.5M17.3 6.7l-1.24 1.24M7.94 16.06 6.7 17.3M17.3 17.3l-1.24-1.24M7.94 7.94 6.7 6.7" />
    </ManageIcon>
  )
}

export function ManageMoonIcon() {
  return (
    <ManageIcon>
      <path d="M16.5 14.2A6.6 6.6 0 0 1 9.8 4.6 6.6 6.6 0 1 0 16.5 14.2Z" />
    </ManageIcon>
  )
}

export function ManageEyeIcon() {
  return (
    <ManageIcon>
      <path d="M3.5 12s3.2-6.25 8.5-6.25S20.5 12 20.5 12s-3.2 6.25-8.5 6.25S3.5 12 3.5 12Z" />
      <circle cx="12" cy="12" r="2.4" />
    </ManageIcon>
  )
}

export function ManageEyeOffIcon() {
  return (
    <ManageIcon>
      <path d="M4 5.5 20 18.5" />
      <path d="M9.2 9.4A3.1 3.1 0 0 0 12 15.1c.5 0 1-.12 1.4-.34" />
      <path d="M6.1 7.4C4.4 8.7 3.5 12 3.5 12s3.2 6.25 8.5 6.25c1.5 0 2.85-.4 4-1" />
      <path d="M10.2 6.05A8.4 8.4 0 0 1 12 5.75c5.3 0 8.5 6.25 8.5 6.25a14 14 0 0 1-2.2 2.85" />
    </ManageIcon>
  )
}

export function ManageUpIcon() {
  return (
    <ManageIcon>
      <path d="M12 18.5V6.5" />
      <path d="M7 11.5 12 6.5l5 5" />
    </ManageIcon>
  )
}

export function ManageDownIcon() {
  return (
    <ManageIcon>
      <path d="M12 5.5v12" />
      <path d="M7 12.5 12 17.5l5-5" />
    </ManageIcon>
  )
}
