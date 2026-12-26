/**
 * AES-256-GCM secrets at rest.
 * The key is HKDF-SHA-256 from STATS_SECRET (at least 32 characters).
 * STATS_SECRET_PREVIOUS decrypts ciphertext written before a rotation.
 * New writes always use STATS_SECRET. AAD binds ciphertext to its field.
 */

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const SALT = encoder.encode('my-linkpage-stats-v2')
const INFO = encoder.encode('stats-settings')
const MIN_SECRET_LENGTH = 32
export const STATS_SETTINGS_AAD = 'stats-settings'

function configuredSecret(name: 'STATS_SECRET' | 'STATS_SECRET_PREVIOUS'): string | null {
  const value = process.env[name]?.trim() ?? ''
  return value.length >= MIN_SECRET_LENGTH ? value : null
}

export function secretKeyMaterial(): string | null {
  return configuredSecret('STATS_SECRET')
}

function previousSecretKeyMaterial(): string | null {
  return configuredSecret('STATS_SECRET_PREVIOUS')
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function logDecryptFailure(reason: 'missing_secret' | 'invalid_payload' | 'decrypt_failed'): void {
  console.error(JSON.stringify({ scope: 'stats-crypto', event: 'decrypt_failed', reason }))
}

class InvalidPayloadError extends Error {
  constructor() {
    super('invalid_payload')
    this.name = 'InvalidPayloadError'
  }
}

function isInvalidPayload(error: unknown): boolean {
  return error instanceof InvalidPayloadError
}

async function deriveKey(material: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', encoder.encode(material), 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: SALT, info: INFO },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

async function encryptWith(material: string, value: unknown, aad: string): Promise<string> {
  const key = await deriveKey(material)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(aad) },
      key,
      encoder.encode(JSON.stringify(value)),
    ),
  )
  return `${bytesToB64(iv)}.${bytesToB64(cipher)}`
}

async function decryptWith<T>(material: string, payload: string, aad: string): Promise<T> {
  const parts = payload.split('.')
  const [ivPart, cipherPart] = parts
  if (!ivPart || !cipherPart || parts.length !== 2) {
    throw new InvalidPayloadError()
  }
  let iv: Uint8Array
  let cipher: Uint8Array
  try {
    iv = b64ToBytes(ivPart)
    cipher = b64ToBytes(cipherPart)
  } catch {
    throw new InvalidPayloadError()
  }
  if (iv.length !== 12 || cipher.length < 16) {
    throw new InvalidPayloadError()
  }
  const key = await deriveKey(material)
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: asArrayBuffer(iv), additionalData: encoder.encode(aad) },
    key,
    asArrayBuffer(cipher),
  )
  return JSON.parse(decoder.decode(clear)) as T
}

export async function encryptJson(value: unknown, aad: string = STATS_SETTINGS_AAD): Promise<string> {
  const material = secretKeyMaterial()
  if (!material) throw new Error('STATS_SECRET must be at least 32 characters')
  return encryptWith(material, value, aad)
}

export async function decryptJson<T>(payload: string, aad: string = STATS_SETTINGS_AAD): Promise<T | null> {
  const primary = secretKeyMaterial()
  if (!primary) {
    logDecryptFailure('missing_secret')
    return null
  }
  try {
    return await decryptWith<T>(primary, payload, aad)
  } catch (error) {
    if (isInvalidPayload(error)) {
      logDecryptFailure('invalid_payload')
      return null
    }
    const previous = previousSecretKeyMaterial()
    if (previous && previous !== primary) {
      try {
        return await decryptWith<T>(previous, payload, aad)
      } catch (previousError) {
        logDecryptFailure(isInvalidPayload(previousError) ? 'invalid_payload' : 'decrypt_failed')
        return null
      }
    }
    logDecryptFailure('decrypt_failed')
    return null
  }
}
