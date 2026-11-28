/**
 * Serves the built site and the real /api/site-config handler on one origin,
 * so the browser's HTTP cache is part of the test. Playwright routing would
 * hide a 304 from that cache.
 */

import { createServer, type IncomingMessage } from 'node:http'
import { readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import handler from '../api/site-config'
import { __resetSettingsCache } from '../api/stats/_settings'
import { __resetSiteCache } from '../api/stats/_site-store'
import { __resetScriptCache } from '../api/stats/scripts'
import { installMemoryRedis } from '../src/test/memoryRedis'

const dist = join(import.meta.dirname, '../dist')
const redis = installMemoryRedis()

function resetCaches() {
  __resetSiteCache()
  __resetScriptCache()
  __resetSettingsCache()
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  return Buffer.concat(chunks)
}

const server = createServer(async (incoming, outgoing) => {
  const url = new URL(incoming.url ?? '/', 'http://127.0.0.1')
  if (url.pathname === '/__test/replace' && incoming.method === 'POST') {
    redis.store.set('site:config', (await readBody(incoming)).toString('utf8'))
    resetCaches()
    outgoing.writeHead(204)
    outgoing.end()
    return
  }
  if (url.pathname === '/api/site-config') {
    const headers = new Headers()
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (value == null || key === 'host' || key === 'content-length') continue
      headers.set(key, Array.isArray(value) ? value.join(', ') : value)
    }
    const response = await handler(new Request(url, { method: incoming.method, headers }))
    const out: Record<string, string> = {}
    response.headers.forEach((value, key) => {
      if (key === 'content-length' || key === 'transfer-encoding') return
      out[key] = value
    })
    outgoing.writeHead(response.status, out)
    outgoing.end(Buffer.from(await response.arrayBuffer()))
    return
  }

  const relative = normalize(url.pathname === '/' ? 'index.html' : url.pathname.slice(1))
  if (relative.startsWith('..')) {
    outgoing.writeHead(404)
    outgoing.end('missing')
    return
  }
  const file = join(dist, relative)
  try {
    const data = readFileSync(file)
    statSync(file)
    const cache = relative === 'index.html' ? 'no-store' : 'no-cache'
    outgoing.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': cache })
    outgoing.end(data)
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(404)
    outgoing.end('missing')
  }
})

server.listen(0, '127.0.0.1', () => {
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  console.log(`PORT ${port}`)
})
