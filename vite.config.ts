/// <reference types="vitest/config" />
import { sentryVitePlugin } from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function packageName(id: string): string {
  const marker = 'node_modules/'
  if (!id.includes(marker)) return ''
  const bundled = id.split(marker).pop() ?? ''
  return bundled.startsWith('@') ? bundled.split('/').slice(0, 2).join('/') : bundled.split('/')[0]
}

// Recharts' own dependencies, including the victory-vendor d3 entry it
// imports. The homepage does not import these. Leaving one of them in the
// manage chunk makes the chart chunk import that chunk back.
// clsx is not in this set: recharts 3.11 dropped it, and the homepage
// still reaches clsx through Headless UI's switch.
const chartOnlyPackages = new Set([
  '@reduxjs/toolkit',
  'decimal.js-light',
  'es-toolkit',
  'eventemitter3',
  'immer',
  'react-is',
  'react-redux',
  'redux',
  'redux-thunk',
  'reselect',
  'tiny-invariant',
  'victory-vendor',
])

const contentSecurityPolicy =
  "default-src 'self'; script-src 'self' https://cloud.umami.is https://gc.zgo.at https://static.cloudflareinsights.com; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://cloud.umami.is https://api.umami.is https://gateway.umami.is https://*.goatcounter.com https://cloudflareinsights.com https://*.ingest.us.sentry.io; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"

const securityHeaders = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': contentSecurityPolicy,
}

const uploadSourcemaps = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
)

export default defineConfig({
  define: {
    'import.meta.env.VITE_SENTRY_RELEASE': JSON.stringify(
      process.env.VITE_SENTRY_RELEASE || process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA || ''
    ),
    'import.meta.env.VITE_SENTRY_ENVIRONMENT': JSON.stringify(
      process.env.VITE_SENTRY_ENVIRONMENT || process.env.VERCEL_ENV || ''
    ),
  },
  plugins: [
    tailwindcss(),
    react(),
    ...(uploadSourcemaps
      ? [
          sentryVitePlugin({
            org: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            release: {
              name: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,
            },
            sourcemaps: {
              filesToDeleteAfterUpload: ['./dist/**/*.map'],
            },
          }),
        ]
      : []),
  ],
  server: { headers: securityHeaders },
  preview: { headers: securityHeaders },
  build: {
    // Font subsets start at 2.5 KB. Keep them as files so font-src can stay 'self'.
    assetsInlineLimit: 2048,
    sourcemap: uploadSourcemaps ? 'hidden' : false,
    modulePreload: {
      resolveDependencies(_filename, deps, { hostType }) {
        if (hostType !== 'html') return deps
        // The chart and the manage route load when that route opens.
        return deps.filter((dep) => !dep.includes('recharts') && !dep.includes('ManagePage'))
      },
    },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // React and use-sync-external-store stay out of this chunk.
              // The homepage imports both, so pulling them in would load the chart.
              debugName: 'recharts',
              includeDependenciesRecursively: false,
              name(id) {
                const pkg = packageName(id)
                if (pkg === 'recharts' || pkg === 'd3' || pkg.startsWith('d3-') || chartOnlyPackages.has(pkg)) return 'recharts'
                // The homepage switch does not import this package. Recharts uses the shim,
                // and the manage dashboard uses with-selector through Headless UI. Keeping
                // the whole package in the chart chunk stops those two chunks importing each other.
                if (pkg === 'use-sync-external-store') return 'recharts'
                return null
              },
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    css: false,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
  },
})
