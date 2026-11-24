import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { after, before } from 'node:test'

const run = promisify(execFile)
const testUrl = process.env.TEST_DATABASE_URL
if (!testUrl) throw new Error('Cấu hình TEST_DATABASE_URL trỏ tới PostgreSQL dành riêng cho kiểm thử.')
const database = new URL(testUrl)
if (!['postgresql:', 'postgres:'].includes(database.protocol)) throw new Error('TEST_DATABASE_URL phải là URL PostgreSQL.')
const testSchema = 'smashzone_test_' + randomUUID().replaceAll('-', '')
database.searchParams.set('schema', testSchema)
process.env.DATABASE_URL = database.href
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = randomBytes(32).toString('hex')
process.env.CLIENT_URL = 'http://localhost:5173'
process.env.COOKIE_CROSS_SITE = 'false'
process.env.TRUST_PROXY = '0'

let server
let schemaReady = false
export let prisma
export let base
export const password = randomBytes(16).toString('hex')

before(async () => {
  const db = await import('../src/config/prisma.js')
  prisma = db.prisma
  const prismaCli = fileURLToPath(import.meta.resolve('prisma/build/index.js'))
  const workdir = fileURLToPath(new URL('..', import.meta.url))
  await run(process.execPath, [prismaCli, 'migrate', 'deploy'], { cwd: workdir, env: process.env })
  schemaReady = true
  const { default: app } = await import('../src/app.js')
  server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
    listener.once('error', reject)
  })
  base = 'http://127.0.0.1:' + server.address().port + '/api'
})

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  if (!prisma) return
  try {
    // The schema name is generated from a UUID independently of the supplied URL.
    if (schemaReady) await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${testSchema}" CASCADE`)
  } finally {
    await prisma.$disconnect()
  }
})

export async function request(path, options = {}) {
  const { method = 'GET', body, cookie, csrf = true, origin } = options
  const headers = {}
  if (csrf) headers['X-SmashZone-Request'] = '1'
  if (cookie) headers.Cookie = cookie
  if (origin) headers.Origin = origin
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(base + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await response.json()
  const setCookie = response.headers.get('set-cookie')
  return { status: response.status, cookie: setCookie?.split(';')[0], setCookie, ...json }
}

export function expectStatus(result, status) {
  assert.equal(result.status, status, JSON.stringify(result.data ?? result.message ?? null))
  assert.equal(result.success, status < 400)
  return result.data
}
