import type { ReactNode } from 'react'

function UiIcon({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className ? `ui-icon ${className}` : 'ui-icon'}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export function GlobeIcon() {
  return (
    <UiIcon>
      <circle cx="12" cy="12" r="8.25" />
      <path d="M3.75 12h16.5" />
      <path d="M12 3.75c2.2 2.35 3.4 5.2 3.4 8.25s-1.2 5.9-3.4 8.25c-2.2-2.35-3.4-5.2-3.4-8.25s1.2-5.9 3.4-8.25Z" />
    </UiIcon>
  )
}

export function ChevronIcon() {
  return (
    <UiIcon className="ui-icon-chevron">
      <path d="M6.5 9.5 12 15l5.5-5.5" />
    </UiIcon>
  )
}

export function SunIcon() {
  return (
    <UiIcon>
      <circle cx="12" cy="12" r="3.25" />
      <path d="M12 3.5v1.75M12 18.75V20.5M20.5 12h-1.75M5.25 12H3.5M17.3 6.7l-1.24 1.24M7.94 16.06 6.7 17.3M17.3 17.3l-1.24-1.24M7.94 7.94 6.7 6.7" />
    </UiIcon>
  )
}

export function MoonIcon() {
  return (
    <UiIcon>
      <path d="M16.5 14.2A6.6 6.6 0 0 1 9.8 4.6 6.6 6.6 0 1 0 16.5 14.2Z" />
    </UiIcon>
  )
}

export function CopyIcon() {
  return (
    <UiIcon>
      <rect x="8" y="8" width="11" height="11" rx="1.5" />
      <path d="M6 15.5V6.2A1.7 1.7 0 0 1 7.7 4.5H16" />
    </UiIcon>
  )
}

export function CheckIcon() {
  return (
    <UiIcon>
      <path d="M5 12.5 9.5 17 19 7.5" />
    </UiIcon>
  )
}

export function ExternalIcon() {
  return (
    <UiIcon>
      <path d="M7 17 17 7" />
      <path d="M9 7h8v8" />
    </UiIcon>
  )
}

export function HeartIcon() {
  return (
    <UiIcon className="heart">
      <path d="M12 19.2s-6.2-3.9-6.2-8.1c0-2.9 1.7-4.5 3.8-4.5 1.2 0 2.2.55 2.4 1.45.2-.9 1.2-1.45 2.4-1.45 2.1 0 3.8 1.6 3.8 4.5 0 4.2-6.2 8.1-6.2 8.1Z" />
    </UiIcon>
  )
}
