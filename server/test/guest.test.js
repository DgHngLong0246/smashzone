import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { prisma, request, expectStatus } from './fixture.js'

test('guest checkout, isolation, recovery, stale quote, single cancellation', async () => {
  // Load services only after the fixture has configured the isolated database and JWT secret.
  const { processReview } = await import('../src/services/review.js')
  const category = await prisma.category.create({ data: { name: 'Test', slug: 'test' } })
  const p = await prisma.product.create({ data: { name: 'Test', slug: 'test', categoryId: category.id, brandId: (await prisma.brand.create({ data: { name: 'Brand', slug: 'brand' } })).id,
    description: 'Test', price: 2000000, stock: 2 } })
  const path = '/orders/guest'
  const { cookie } = await request(path + '/session', { method: 'POST' })
  const post = (url, body) => request(path + url, { method: 'POST', cookie, body })
  const guestItems = [{ productId: p.id, quantity: 1 }]
  const quote = expectStatus(await post('/quote', { guestItems }), 200)
  const body = { idempotencyKey: randomUUID(), guestItems, recipientName: 'Guest Test', phone: '0900000000',
    province: 'Ha Noi', ward: 'Ward', shippingAddress: 'Test address',
    expected: { total: Number(quote.totalAmount), items: [{ id: quote.lines[0].id, quantity: 1, unitPrice: 2000000 }] } }
  expectStatus(await post('', { ...body, expected: { ...body.expected, total: 1 } }), 409)
  await prisma.priceRule.create({ data: { key: quote.lines[0].id, cost: 1790000, extra: 0, minimum: 200000,
    margin: 10, rates: [3,5,10,15,20], enabled: true } })
  const deal = expectStatus(await post('/quote', { guestItems, code: 'SZ-BEST' }), 200)
  assert.equal(deal.discount, '10000')
  const offers = expectStatus(await request('/offers'), 200)
  assert.equal(offers.deals.length, 1)
  assert.ok(!JSON.stringify(offers).includes('1790000'))
  body.couponCode = 'SZ-KHO'
  body.expected.total = Number(deal.totalAmount)
  const a = expectStatus(await post('', body), 201)
  assert.equal(a.guestHash, undefined)
  assert.equal(expectStatus(await post('', body), 201).id, a.id)
  assert.equal(expectStatus(await request(path + '/recover/' + body.idempotencyKey, { cookie }), 200).id, a.id)
  const other = (await request(path + '/session', { method: 'POST' })).cookie
  expectStatus(await request(path + '/' + a.id, { cookie: other }), 404)
  const track = { method: 'POST', body: { code: a.orderCode, number: body.phone } }
  assert.deepEqual(expectStatus(await request(path + '/track', track), 200), { status: 'PENDING' })
  assert.equal(expectStatus(await request(path + '/track', { ...track, cookie }), 200).id, a.id)
  const review = (order, input) => processReview(order.id, 'staff', { version: order.updatedAt, ...input })
  await review(a, { action: 'CONTACT', reason: 'No reply', note: 'PRIVATE', next: new Date(Date.now()+3600000).toISOString() })
  const read = async id => expectStatus(await request(path + '/' + id, { cookie }), 200)
  const contact = await read(a.id)
  assert.ok(!JSON.stringify(contact).includes('PRIVATE'))
  assert.equal(contact.reviewStage, 'CONTACT')
  await review(contact, { action: 'EDIT', reason: 'Request', recipientName: 'Guest Test', phone: body.phone,
    shippingAddress: 'Changed address', province: 'Ha Noi', ward: 'Ward', customerNote: '', estimate: null })
  assert.equal((await read(a.id)).shippingAddress, 'Changed address')
  const cancel = owner => request(path + '/' + a.id + '/cancel', { method: 'PATCH', cookie: owner })
  expectStatus(await cancel(other), 404)
  expectStatus(await cancel(cookie), 200)
  expectStatus(await cancel(cookie), 409)
  assert.equal((await prisma.product.findUnique({ where: { id: p.id } })).stock, 2)
  const b = expectStatus(await post('', { ...body, idempotencyKey: randomUUID() }), 201)
  const confirm = () => review(b, { action: 'CONFIRMED', checked: true, method: 'PHONE' })
  const results = await Promise.allSettled([confirm(),confirm()])
  assert.equal(results.filter(r => r.status === 'fulfilled').length,1)
  await review(await read(b.id), { action: 'PACKING' })
  await review(await read(b.id), { action: 'READY' })
  assert.equal((await read(b.id)).reviewStage, 'READY')
  assert.equal((await prisma.product.findUnique({ where: { id: p.id } })).stock, 1)
})
