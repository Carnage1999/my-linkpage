/**
 * GET /api/stats/check — Vercel Edge adapter.
 * @see _handlers.ts for the platform-agnostic implementation.
 */

import { handleCheck } from './_handlers'
import { withSentry } from '../_sentry'

export const config = { runtime: 'edge' }
export default withSentry(handleCheck)
