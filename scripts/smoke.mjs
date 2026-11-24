import assert from 'node:assert/strict'

const input = process.argv[2]
if (!input) throw new Error('Usage: npm run smoke -- https://your-shop.vercel.app')
const base = new URL(input)
if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password) throw new Error('Expected an HTTP(S) origin.')

async function get(path, type) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(70_000) })
  assert.equal(response.status, 200, path + ' should return 200')
  assert.ok(response.headers.get('content-type')?.includes(type), path + ' should serve ' + type)
  return response
}

const deepLink = await (await get('/admin/orders', 'text/html')).text()
assert.match(deepLink, /id="root"/)
const script = deepLink.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
assert.ok(script, 'The SPA should reference a built JavaScript asset.')
await get(script, 'javascript')

const health = await (await get('/api/health', 'application/json')).json()
assert.equal(health.data?.status, 'ok')
const ready = await (await get('/api/health/ready', 'application/json')).json()
assert.equal(ready.data?.status, 'ready')
const catalog = await (await get('/api/products?limit=1', 'application/json')).json()
assert.equal(catalog.success, true)
assert.ok(Array.isArray(catalog.data) && Number.isInteger(catalog.meta?.total))

const auth = await fetch(new URL('/api/auth/me', base), { signal: AbortSignal.timeout(20_000) })
assert.equal(auth.status, 401)
assert.ok(auth.headers.get('content-type')?.includes('application/json'))
const missing = await fetch(new URL('/api/__smoke_not_found', base), { signal: AbortSignal.timeout(20_000) })
assert.equal(missing.status, 404)
assert.equal((await missing.json()).success, false)
console.log('SPA, JavaScript, API proxy, catalog and anonymous session checks passed. Products:', catalog.meta.total)
