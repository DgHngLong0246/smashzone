import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { after, before, test } from 'node:test'
import bcrypt from 'bcrypt'

const run = promisify(execFile)
const testUrl = process.env.TEST_DATABASE_URL
if (!testUrl) throw new Error('Cấu hình TEST_DATABASE_URL trỏ tới PostgreSQL dành cho kiểm thử.')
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
let prisma
let base
const password = randomBytes(16).toString('hex')

before(async () => {
  const db = await import('../src/config/prisma.js')
  prisma = db.prisma
  const prismaCli = fileURLToPath(import.meta.resolve('prisma/build/index.js'))
  const workdir = fileURLToPath(new URL('..', import.meta.url))
  await run(process.execPath, [prismaCli, 'migrate', 'deploy'], { cwd: workdir, env: process.env })
  const { default: app } = await import('../src/app.js')
  server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
    listener.once('error', reject)
  })
  base = 'http://127.0.0.1:' + server.address().port + '/api'
})

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  if (prisma) {
    // Schema name is generated above from a UUID, independent of the supplied URL.
    try {
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${testSchema}" CASCADE`)
    } finally {
      await prisma.$disconnect()
    }
  }
})

async function request(path, options = {}) {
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

function expectStatus(result, status) {
  assert.equal(result.status, status, JSON.stringify(result.data ?? result.message ?? null))
  assert.equal(result.success, status < 400)
  return result.data
}

test('authentication, catalog CRUD, cart isolation, concurrent checkout and inventory', async () => {
  expectStatus(await request('/health'), 200)
  assert.equal((await request('/auth/me')).status, 401)
  const register = (name, email, extra = {}) => request('/auth/register', { method: 'POST', body: { name, email, password }, ...extra })
  assert.equal((await register('Buyer A', 'a@example.test', { csrf: false })).status, 403)
  assert.equal((await register('Buyer A', 'a@example.test', { origin: 'https://other.example' })).status, 403)
  assert.equal((await register('Buyer A', 'a@example.test', { body: { name: 'Buyer A', email: 'a@example.test', password, role: 'ADMIN' } })).status, 400)

  const buyerA = await register('Buyer A', ' A@example.test ')
  const buyerB = await register('Buyer B', 'b@example.test')
  for (const user of [buyerA, buyerB]) {
    const profile = expectStatus(user, 201)
    assert.equal(profile.role, 'USER')
    assert.ok(!Object.hasOwn(profile, 'passwordHash'))
    assert.match(user.setCookie, /HttpOnly/)
    assert.match(user.setCookie, /SameSite=Lax/)
  }
  assert.equal(buyerA.data.email, 'a@example.test')
  assert.equal((await request('/admin/users', { cookie: buyerA.cookie })).status, 403)
  assert.equal((await request('/admin/users')).status, 401)
  assert.equal((await request('/products', { method: 'POST', cookie: buyerA.cookie, body: {} })).status, 403)
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: buyerA.data.email, password: 'invalid' } })).status, 401)
  await prisma.user.create({ data: { name: 'QA Admin', email: 'admin@example.test', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })
  const admin = await request('/auth/login', { method: 'POST', body: { email: 'admin@example.test', password } })
  assert.equal(expectStatus(admin, 200).role, 'ADMIN')
  const adminCall = (path, method = 'GET', body) => request(path, { method, body, cookie: admin.cookie })
  const category = expectStatus(await adminCall('/categories', 'POST', { name: 'Vợt thử nghiệm' }), 201)
  const brand = expectStatus(await adminCall('/brands', 'POST', { name: 'Nhãn thử nghiệm' }), 201)
  const payload = { name: 'Vợt kiểm thử', description: 'Sản phẩm kiểm thử giao dịch.', categoryId: category.id, brandId: brand.id, price: 123456.25 }
  const product = expectStatus(await adminCall('/products', 'POST', { ...payload, stock: 1 }), 201)
  const variantProduct = expectStatus(await adminCall('/products', 'POST', {
    ...payload, name: 'Vợt có biến thể', variants: [{ sku: 'QA-4U', options: { weight: '4U' }, stock: 2 }],
    images: [{ imageUrl: '/images/category-0.jpg' }],
  }), 201)
  assert.equal(variantProduct.stock, 2)
  assert.equal((await request('/products?q=vot%20kiem%20thu&stock=available&limit=1')).meta.total, 1)
  assert.equal((await adminCall('/categories/' + category.id, 'DELETE')).status, 409)

  const cart = (user, path = '/cart', method = 'GET', body) => request(path, { method, body, cookie: user.cookie })
  assert.equal((await cart(buyerA, '/cart/items', 'POST', { productId: variantProduct.id, quantity: 1 })).status, 409)
  const draft = { mergeId: randomUUID(), items: [
    { productId: variantProduct.id, variantId: variantProduct.variants[0].id, quantity: 1 },
  ] }
  for (let attempt = 0; attempt < 2; attempt++) {
    const replay = expectStatus(await cart(buyerA, '/cart/merge', 'POST', draft), 200)
    assert.equal(replay.cart.count, 1)
  }
  const merge = expectStatus(await cart(buyerA, '/cart/merge', 'POST', { items: [
    { productId: variantProduct.id, variantId: variantProduct.variants[0].id, quantity: 9 },
  ] }), 200)
  assert.equal(merge.changes[0].appliedQuantity, 1)
  const variantLine = merge.cart.items[0]
  assert.equal((await cart(buyerB, '/cart/items/' + variantLine.id, 'PATCH', { quantity: 1 })).status, 404)
  expectStatus(await cart(buyerA, '/cart/items/' + variantLine.id, 'PATCH', { quantity: 1 }), 200)
  expectStatus(await cart(buyerA, '/cart/items/' + variantLine.id, 'DELETE'), 200)

  for (const buyer of [buyerA, buyerB]) {
    expectStatus(await cart(buyer, '/cart/items', 'POST', { productId: product.id, quantity: 1 }), 201)
  }
  assert.equal((await cart(buyerA, '/cart/items', 'POST', { productId: product.id, quantity: 1 })).status, 409)
  expectStatus(await adminCall('/products/' + product.id, 'PATCH', { price: 125000.25 }), 200)
  const address = { recipientName: 'QA Buyer', phone: '0900000000', shippingAddress: '123 Test Address', province: 'Da Nang' }
  const outcomes = await Promise.all([buyerA, buyerB].map(buyer => cart(buyer, '/orders', 'POST', address)))
  assert.deepEqual(outcomes.map(result => result.status).sort(), [201, 409])
  const winnerIndex = outcomes.findIndex(result => result.status === 201)
  const winner = [buyerA, buyerB][winnerIndex]
  const loser = [buyerB, buyerA][winnerIndex]
  const purchase = outcomes[winnerIndex].data
  assert.equal(purchase.totalAmount, '155000.25')
  assert.equal(purchase.items[0].unitPrice, '125000.25')
  assert.equal((await cart(winner)).data.count, 0)
  assert.equal((await cart(loser)).data.count, 1)
  assert.equal((await cart(loser, '/orders/' + purchase.id)).status, 404)
  assert.equal((await cart(loser, '/orders/' + purchase.id + '/cancel', 'PATCH')).status, 404)
  assert.equal((await cart(winner, '/orders/my-orders')).data.length, 1)
  assert.equal((await adminCall('/admin/orders/' + purchase.id + '/status', 'PATCH', { status: 'SHIPPING' })).status, 409)
  await Promise.all([1, 2].map(() => cart(winner, '/orders/' + purchase.id + '/cancel', 'PATCH'))).then(results => {
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409])
  })
  assert.equal((await request('/products/' + product.slug)).data.stock, 1)
  const second = expectStatus(await cart(loser, '/orders', 'POST', address), 201)
  for (const status of ['CONFIRMED', 'SHIPPING', 'DELIVERED']) {
    expectStatus(await adminCall('/admin/orders/' + second.id + '/status', 'PATCH', { status }), 200)
  }
  assert.equal((await cart(loser, '/orders/' + second.id + '/cancel', 'PATCH')).status, 409)
  assert.equal((await request('/products/' + product.slug)).data.soldCount, 1)
  const dashboard = expectStatus(await adminCall('/admin/dashboard'), 200)
  assert.equal(dashboard.revenue, '155000.25')
  assert.equal(dashboard.monthlyRevenue.at(-1).amount, '155000.25')
  assert.equal(dashboard.recentOrders.length, 2)
  expectStatus(await adminCall('/products/' + product.id, 'DELETE'), 200)
  assert.equal((await request('/products/' + product.slug)).status, 404)
  assert.equal((await adminCall('/admin/products?visibility=inactive')).data.length, 1)
  const variantId = variantProduct.variants[0].id
  expectStatus(await cart(winner, '/cart/items', 'POST', { productId: variantProduct.id, variantId, quantity: 1 }), 201)
  const variantOrder = expectStatus(await cart(winner, '/orders', 'POST', address), 201)
  assert.equal((await request('/products/' + variantProduct.slug)).data.stock, 1)
  assert.equal(variantOrder.items[0].variantLabel, 'weight 4U')
  expectStatus(await cart(winner, '/orders/' + variantOrder.id + '/cancel', 'PATCH'), 200)
  assert.equal((await request('/products/' + variantProduct.slug)).data.stock, 2)

  const newPassword = randomBytes(16).toString('hex')
  expectStatus(await cart(winner, '/auth/change-password', 'PATCH', { currentPassword: password, newPassword }), 200)
  assert.equal((await request('/auth/me', { cookie: winner.cookie })).status, 401)
  const loggedIn = await request('/auth/login', { method: 'POST', body: { email: winner.data.email, password: newPassword } })
  expectStatus(loggedIn, 200)
  expectStatus(await cart(loggedIn, '/auth/logout', 'POST'), 200)
  assert.equal((await request('/auth/me', { cookie: loggedIn.cookie })).status, 401)

  const token = randomBytes(32).toString('hex')
  await prisma.passwordResetToken.create({ data: {
    userId: winner.data.id, tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 60000),
  } })
  expectStatus(await request('/auth/reset-password', { method: 'POST', body: { token, newPassword: password } }), 200)
  assert.equal((await request('/auth/reset-password', { method: 'POST', body: { token, newPassword: password } })).status, 400)
  expectStatus(await adminCall('/admin/users/' + loser.data.id + '/status', 'PATCH', { isActive: false }), 200)
  assert.equal((await request('/auth/me', { cookie: loser.cookie })).status, 401)
})
