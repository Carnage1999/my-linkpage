/**
 * HMAC-based token helpers for stats dashboard authentication.
 *
 * Uses the Web Crypto API — works on Vercel Edge, Cloudflare Workers,
 * Netlify Edge Functions, Deno Deploy, and Node.js 18+.
 *
 * Required environment variables:
 *   STATS_PASSWORD — dashboard access password (feature disabled if unset)
 *   STATS_SECRET — session token signing key, at least 32 characters
 *
 * Token format: `{hmac_hex}.{timestamp_ms}`
 * Expires after 24 hours.
 */

const encoder = new TextEncoder()
const TOKEN_MAX_AGE = 24 * 60 * 60 * 1000 // 24 hours
const MIN_SECRET_LENGTH = 32

function getPassword(): string | undefined {
  return process.env.STATS_PASSWORD
}

function getSigningKey(): string | undefined {
  const secret = process.env.STATS_SECRET?.trim()
  if (!secret || secret.length < MIN_SECRET_LENGTH) return undefined
  return secret
}

export function isStatsEnabled(): boolean {
  return !!getPassword()
}

export function isStatsSecretConfigured(): boolean {
  return Boolean(getSigningKey())
}

async function hmacSha256(key: string, data: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data))
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

export async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([sha256Bytes(a), sha256Bytes(b)])
  let result = 0
  for (let i = 0; i < left.length; i += 1) {
    result |= left[i]! ^ right[i]!
  }
  return result === 0
}

export async function createToken(): Promise<string> {
  const signingKey = getSigningKey()
  if (!signingKey) throw new Error('STATS_SECRET must be at least 32 characters')
  const ts = Date.now().toString()
  const hmac = await hmacSha256(signingKey, ts)
  return `${hmac}.${ts}`
}

export async function verifyToken(token: string): Promise<boolean> {
  const signingKey = getSigningKey()
  if (!signingKey) return false

  const dotIndex = token.lastIndexOf('.')
  if (dotIndex === -1) return false

  const hmacHex = token.slice(0, dotIndex)
  const ts = token.slice(dotIndex + 1)
  const timestamp = Number(ts)

  if (Number.isNaN(timestamp)) return false
  if (timestamp > Date.now() + 60_000) return false
  if (Date.now() - timestamp > TOKEN_MAX_AGE) return false

  const expected = await hmacSha256(signingKey, ts)
  return timingSafeEqual(hmacHex, expected)
}

export async function verifyPassword(password: string): Promise<boolean> {
  const expected = getPassword()
  if (!expected) return false
  return timingSafeEqual(expected, password)
}
