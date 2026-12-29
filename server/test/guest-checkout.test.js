import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import bcrypt from 'bcrypt'
import { password, prisma, request, expectStatus } from './fixture.js'

test('guest checkout, recovery, privacy, inventory, payments and revenue', async () => {
  Object.assign(process.env, {
    VIETQR_IMAGE_URL: "https://example.test/qr.png",
    VNPAY_TMN_CODE: 'TEST0001',
    VNPAY_CHECKOUT_ENABLED: 'true',
    VNPAY_HASH_SECRET: randomUUID(),
    VNPAY_PAYMENT_URL: 'https://gateway.example.test/pay',
    VNPAY_API_URL: 'https://gateway.example.test/query',
    VNPAY_RETURN_URL: 'https://api.example.test/api/payments/vnpay/return',
    VNPAY_RESULT_URL: 'https://shop.example.test/payment-result',
  })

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
  expectStatus(await post('', { ...body, expected: { ...body.expected, items: [{ ...body.expected.items[0], stock: 3 }] } }), 409)
  await prisma.priceRule.create({ data: { key: JSON.stringify([p.id, null]), cost: 50000, extra: 0, minimum: 1, margin: 5, enabled: true, rates: [3,5,10,15,20] } })
  await prisma.coupon.create({ data: { code: 'QA10', percent: 10, maxUses: 5, expiresAt: new Date('2099-01-01') } })
  const deal = expectStatus(await post('/quote', { guestItems, code: 'QA10' }), 200)
  assert.equal(deal.discount, '200000')
  body.couponCode = 'QA10'
  body.expected.total = Number(deal.totalAmount)
  const submitted = await Promise.all([post('', body), post('', body)])
  const a = expectStatus(submitted[0], 201)
  assert.equal(expectStatus(submitted[1], 201).id, a.id)
  assert.equal((await prisma.coupon.findUnique({ where: { code: 'QA10' } })).used, 1)
  assert.equal(a.guestHash, undefined)
  assert.equal(expectStatus(await post('', body), 201).id, a.id)
  assert.equal(expectStatus(await request(path + '/recover/' + body.idempotencyKey, { cookie }), 200).id, a.id)
  const other = (await request(path + '/session', { method: 'POST' })).cookie
  expectStatus(await request(path + '/' + a.id, { cookie: other }), 404)
  const track = { method: 'POST', body: { code: a.orderCode, number: body.phone } }
  assert.deepEqual(expectStatus(await request(path + '/track', track), 200), { status: 'PENDING' })
  assert.equal(expectStatus(await request(path + '/track', { ...track, cookie }), 200).id, a.id)
  const cancel = owner => request(path + '/' + a.id + '/cancel', { method: 'PATCH', cookie: owner })
  expectStatus(await cancel(other), 404)
  expectStatus(await cancel(cookie), 200)
  expectStatus(await cancel(cookie), 409)
  assert.equal((await prisma.product.findUnique({ where: { id: p.id } })).stock, 2)
  const fields = { categoryId: category.id, brandId: p.brandId, description: 'Guest QA', price: 1000000 }
  const v = await prisma.product.create({ data: { ...fields, name: 'Variant', slug: 'variant',
    variants: { create: { sku: 'SIZE40', options: { size: '40' }, stock: 2 } } }, include: { variants: true } })
  const sku = { productId: v.id, variantId: v.variants[0].id, quantity: 1 }
  const combo = await prisma.product.create({ data: { ...fields, name: 'Combo', slug: 'combo', isBundle: true,
    bundleParts: { create: [sku, ...guestItems] } } })
  const mixed = [sku, { productId: combo.id, quantity: 1 }]
  const preview = expectStatus(await post('/quote', { guestItems: mixed }), 200)
  const input = { ...body, guestItems: mixed, idempotencyKey: randomUUID(), couponCode: undefined,
    expected: { total: Number(preview.totalAmount), items: preview.lines.map(l => ({ id: l.id, quantity: 1, unitPrice: 1000000 })) } }
  const order = expectStatus(await post('', input), 201)
  assert.equal(order.items.length, 2)
  assert.equal((await prisma.productVariant.findUnique({ where: { id: sku.variantId } })).stock, 0)
  expectStatus(await post('', { ...input, idempotencyKey: randomUUID() }), 409)
  expectStatus(await request(path + '/' + order.id + '/cancel', { method: 'PATCH', cookie }), 200)
  assert.equal((await prisma.productVariant.findUnique({ where: { id: sku.variantId } })).stock, 2)
  const email = 'guest-admin@example.test'
  await prisma.user.create({ data: { name: 'Test', email, passwordHash: await bcrypt.hash(password,4), role: 'ADMIN' } })
  const admin = (await request('/auth/login', { method: 'POST', body: { email, password } })).cookie
  const sale = expectStatus(await post('', { ...body, idempotencyKey: randomUUID() }), 201)
  for (const status of ['CONFIRMED','SHIPPING','DELIVERED']) {
    expectStatus(await request('/admin/orders/' + sale.id + '/status', { method: 'PATCH', cookie: admin, body: { status } }), 200)
  }
  const collect = () => request('/admin/orders/'+sale.id+'/cod/confirm',{method:'POST',cookie:admin})
  expectStatus(await collect(),200)
  expectStatus(await collect(),200)
  assert.equal(await prisma.orderEvent.count({where:{orderId:sale.id,action:'COD_PAID'}}),1)
  const dashboard = expectStatus(await request('/admin/dashboard', { cookie: admin }), 200)
  assert.equal(dashboard.users, 0)
  assert.equal(dashboard.guestOrders, 3)
  assert.equal(dashboard.revenue, '1800000')
  assert.equal(dashboard.insights.customers.length, 0)
  await prisma.product.update({ where: { id: p.id }, data: { stock: 3, stringing: { strings: ['BG65'], min: 18, max: 30, fee: 100000 } } })
  const report = async () => expectStatus(await request('/admin/pricing',{ cookie:admin }),200).sales.profit
  assert.equal(await report(),'1750000')
  const refund = (reference,amount,recoveredCost='0') => request('/admin/orders/'+sale.id+'/product-refunds',
    { method:'POST', cookie:admin, body:{reference,amount,recoveredCost} })
  expectStatus(await refund('FIRST','200000'),200)
  expectStatus(await refund('FIRST','200000'),200)
  assert.equal(await report(),'1550000')
  assert.equal(expectStatus(await request('/admin/dashboard', { cookie:admin }),200).revenue,'1600000')
  expectStatus(await refund('EXCESS','1600001'),400)
  expectStatus(await refund('RETURN','1600000','50000'),200)
  assert.equal(await report(),'0')
  const stringing = [{ itemId: quote.lines[0].id, type: 'BG65', tension: 24 }]
  const qr = expectStatus(await post('', { ...body, idempotencyKey: randomUUID(), couponCode: undefined, stringing,
    paymentMethod: 'VIETQR', expected: { total: 2100000, items: [{ ...body.expected.items[0], unitPrice: 2100000 }] } }), 201)
  assert.equal(qr.items[0].stringing.type, 'BG65')
  assert.equal(qr.paymentStatus, 'PENDING')
  const online = expectStatus(await post('', { ...body, idempotencyKey: randomUUID(), paymentMethod: 'VNPAY' }), 201)
  const payPath = '/' + online.id + '/pay'
  expectStatus(await request(path + payPath, { method: 'POST', cookie: other }), 404)
  expectStatus(await post(payPath), 200)
  expectStatus(await post(payPath), 200)
  assert.equal(await prisma.payment.count({ where: { orderId: online.id } }), 1)
})
