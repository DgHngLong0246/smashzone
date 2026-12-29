import assert from 'node:assert/strict'
import { randomBytes, randomUUID, createHmac } from 'node:crypto'
import { test } from 'node:test'
import bcrypt from 'bcrypt'
import { base, expectStatus, password, prisma, request } from './fixture.js'

const gatewaySecret = randomBytes(32).toString('hex')
Object.assign(process.env, {
  VNPAY_TMN_CODE: 'TEST0001',
  VNPAY_CHECKOUT_ENABLED: 'true',
  VNPAY_HASH_SECRET: gatewaySecret,
  VNPAY_PAYMENT_URL: 'https://gateway.example.test/pay',
  VNPAY_API_URL: 'https://gateway.example.test/query',
  VNPAY_RETURN_URL: 'https://api.example.test/api/payments/vnpay/return',
  VNPAY_RESULT_URL: 'https://shop.example.test/payment-result',
})

test('VNPAY QueryDr verifies the signed gateway response', async t => {
  const { queryVnpay, requireVnpay } = await import('../src/services/vnpay.js')
  const config = requireVnpay()
  const payment = { transactionRef: 'vnpquery01', createdAt: new Date('2026-11-24T01:02:03Z') }
  const fields = {
    vnp_ResponseId: 'query-response', vnp_Command: 'querydr', vnp_ResponseCode: '00',
    vnp_Message: 'Success', vnp_TmnCode: 'TEST0001', vnp_TxnRef: payment.transactionRef,
    vnp_Amount: '20000000', vnp_BankCode: 'NCB', vnp_PayDate: '20261124080204',
    vnp_TransactionNo: '10001', vnp_TransactionType: '01', vnp_TransactionStatus: '00',
    vnp_OrderInfo: 'Thanh toan', vnp_PromotionCode: '', vnp_PromotionAmount: '',
  }
  const hash = data => createHmac('sha512', gatewaySecret).update(data).digest('hex')
  const vnp_SecureHash = hash(Object.values(fields).join('|'))
  let amount = fields.vnp_Amount
  t.mock.method(globalThis, 'fetch', async (_url, { body }) => {
    const { vnp_SecureHash: requestHash, ...params } = JSON.parse(body)
    assert.equal(requestHash, hash(Object.values(params).join('|')))
    assert.equal(params.vnp_TransactionDate, '20261124080203')
    return Response.json({ ...fields, vnp_Amount: amount, vnp_SecureHash })
  })
  const order = { orderCode: 'SZ-QUERY' }
  assert.equal((await queryVnpay(payment, order, '127.0.0.1', config)).vnp_TransactionNo, '10001')
  amount = '10000000'
  await assert.rejects(() => queryVnpay(payment, order, '127.0.0.1', config), { status: 409 })
})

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

  const cart = (user, path = '/cart', method = 'GET', body) => request(path, {
    method, body: path === '/orders' && method === 'POST' ? { idempotencyKey: randomUUID(), ...body } : body, cookie: user.cookie,
  })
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
  assert.equal(second.status, 'PENDING')
  const secondPath = '/admin/orders/' + second.id
  assert.equal((await cart(loser, secondPath + '/status', 'PATCH', { status: 'CONFIRMED' })).status, 403)
  assert.equal((await adminCall(secondPath + '/cod/confirm', 'POST')).status, 409)
  for (const status of ['CONFIRMED', 'SHIPPING', 'DELIVERED']) {
    const updated = expectStatus(await adminCall(secondPath + '/status', 'PATCH', { status }), 200)
    if (status === 'CONFIRMED') {
      assert.ok(updated.confirmedAt && updated.confirmedBy)
      const repeat = expectStatus(await adminCall(secondPath + '/status', 'PATCH', { status }), 200)
      assert.equal(repeat.confirmedAt, updated.confirmedAt)
      assert.equal(repeat.confirmedBy, updated.confirmedBy)
      const customerOrder = expectStatus(await cart(loser, '/orders/' + second.id), 200)
      assert.equal(customerOrder.status, 'CONFIRMED')
      assert.equal(customerOrder.confirmedBy, undefined)
    }
  }
  assert.equal((await cart(loser, '/orders/' + second.id + '/cancel', 'PATCH')).status, 409)
  assert.equal((await request('/products/' + product.slug)).data.soldCount, 1)
  assert.equal(expectStatus(await adminCall('/admin/dashboard'), 200).recognizedOrders, 0)
  assert.equal((await cart(loser, secondPath + '/cod/confirm', 'POST')).status, 403)
  const collected = expectStatus(await adminCall(secondPath + '/cod/confirm', 'POST'), 200)
  assert.ok(collected.salesRecognizedAt)
  const repeated = expectStatus(await adminCall(secondPath + '/cod/confirm', 'POST'), 200)
  assert.equal(repeated.salesRecognizedAt, collected.salesRecognizedAt)
  const refund = { reference: 'QA-COD-REFUND', amount: '25000' }
  assert.equal((await cart(loser, secondPath + '/product-refunds', 'POST', refund)).status, 403)
  const refundResults = await Promise.all([refund, refund].map(body => adminCall(secondPath + '/product-refunds', 'POST', body)))
  refundResults.forEach(result => expectStatus(result, 200))
  expectStatus(await adminCall(secondPath + '/product-refunds', 'POST', { ...refund, amount: '1' }), 409)
  expectStatus(await adminCall(secondPath + '/product-refunds', 'POST', { reference: 'QA-TOO-MUCH', amount: '100000.26' }), 400)
  const dashboard = expectStatus(await adminCall('/admin/dashboard'), 200)
  assert.equal(dashboard.revenue, '100000.25')
  assert.equal(dashboard.recognizedOrders, 1)
  assert.equal(dashboard.monthlyRevenue.at(-1).amount, '100000.25')
  assert.equal(dashboard.recentOrders.length, 2)
  assert.equal(expectStatus(await adminCall('/admin/dashboard?from=2000-01-01&to=2000-01-01'), 200).recognizedOrders, 0)
  expectStatus(await adminCall('/products/' + product.id, 'DELETE'), 200)
  assert.equal((await request('/products/' + product.slug)).status, 404)
  assert.equal((await adminCall('/admin/products?visibility=inactive')).data.length, 1)
  const variantId = variantProduct.variants[0].id
  expectStatus(await cart(winner, '/cart/items', 'POST', { productId: variantProduct.id, variantId, quantity: 1 }), 201)
  const variantOrder = expectStatus(await cart(winner, '/orders', 'POST', address), 201)
  assert.equal((await request('/products/' + variantProduct.slug)).data.stock, 1)
  assert.equal(variantOrder.items[0].variantLabel, 'weight 4U')
  assert.equal(variantOrder.items[0].sku, 'QA-4U')
  expectStatus(await cart(winner, '/orders/' + variantOrder.id + '/cancel', 'PATCH'), 200)
  assert.equal((await request('/products/' + variantProduct.slug)).data.stock, 2)

  const selection = expectStatus(await cart(winner, '/cart/items', 'POST', { productId: variantProduct.id, variantId, quantity: 1 }), 201)
  const expected = { total: Number(selection.totalAmount), items: [{
    id: selection.items[0].id, quantity: 1, unitPrice: Number(selection.items[0].variant.price ?? variantProduct.price),
  }] }
  const selected = { ...address, itemIds: [selection.items[0].id], idempotencyKey: randomUUID(), expected }
  assert.equal((await cart(winner, '/orders', 'POST', { ...selected, totalAmount: 1 })).status, 400)
  assert.equal((await cart(winner, '/orders', 'POST', { ...selected, expected: { ...expected, total: expected.total + 1 } })).status, 409)
  assert.equal((await cart(winner, '/orders', 'POST', { ...selected, expected: { ...expected,
    items: [{ ...expected.items[0], unitPrice: expected.items[0].unitPrice + 1 }],
  } })).status, 409)
  const replays = await Promise.all([1, 2].map(() => cart(winner, '/orders', 'POST', selected)))
  const selectedOrder = expectStatus(replays[0], 201)
  assert.equal(expectStatus(replays[1], 201).id, selectedOrder.id)
  assert.equal((await cart(winner, '/orders', 'POST', { ...selected, note: 'Changed' })).status, 409)
  assert.equal((await request('/products/' + variantProduct.slug)).data.stock, 1)
  await cart(winner, '/orders/' + selectedOrder.id + '/cancel', 'PATCH')

  const rackets = await prisma.category.create({ data: { name: 'Vợt', slug: 'vot-cau-long' } })
  const onlineProduct = expectStatus(await adminCall('/products', 'POST', {
    ...payload, categoryId: rackets.id, name: 'Vợt VNPAY', price: 150000, originalPrice: 200000,
    specifications: { 'Độ cứng': 'Cứng' },
    variants: [{ sku: 'VNPAY-4U', options: { 'Trọng lượng': '4U' }, stock: 2, price: 170000 }],
  }), 201)
  const facets = expectStatus(await request('/categories/vot-cau-long/facets'), 200)
  assert.deepEqual(facets.map(item => item.key), ['weight', 'stiffness'])
  const query = new URLSearchParams({ category: rackets.slug, promo: 'true', attrs: 'weight=4U&stiffness=' + encodeURIComponent('Cứng') })
  assert.deepEqual((await request('/products?' + query)).data.map(item => item.id), [onlineProduct.id])
  const onlineDraft = { productId: onlineProduct.id, variantId: onlineProduct.variants[0].id, quantity: 1 }
  const newOnlineOrder = async () => {
    await cart(winner, '/cart/items', 'POST', onlineDraft)
    return expectStatus(await cart(winner, '/orders', 'POST', { ...address, paymentMethod: 'VNPAY', idempotencyKey: randomUUID() }), 201)
  }
  const online = await newOnlineOrder()
  const start = expectStatus(await cart(winner, '/payments/vnpay/' + online.id + '/create', 'POST'), 200)
  assert.equal(new URL(start.paymentUrl).searchParams.get('vnp_Amount'), '20000000')
  assert.equal(online.items[0].unitPrice, '170000')
  expectStatus(await adminCall('/admin/orders/' + online.id + '/status', 'PATCH', { status: 'CONFIRMED' }), 200)
  assert.equal((await adminCall('/admin/orders/' + online.id + '/status', 'PATCH', { status: 'SHIPPING' })).status, 409)

  function callback(payment, fields) {
    const values = { vnp_TmnCode: 'TEST0001', vnp_TxnRef: payment.transactionRef,
      vnp_Amount: '20000000', vnp_ResponseCode: '00', vnp_TransactionStatus: '00',
      vnp_TransactionNo: '10001', ...fields }
    const data = new URLSearchParams(Object.entries(values).sort(([left], [right]) => left < right ? -1 : 1)).toString()
    return data + '&vnp_SecureHash=' + createHmac('sha512', gatewaySecret).update(data).digest('hex')
  }
  const ipn = async query => (await (await fetch(base + '/payments/vnpay/ipn?' + query)).json()).RspCode
  const good = callback(online.payments[0])
  assert.equal(await ipn(good.replace('10001', '10002')), '97')
  assert.equal(await ipn(callback(online.payments[0], { vnp_Amount: '10000000' })), '04')
  const returned = await fetch(base + '/payments/vnpay/return?' + good, { redirect: 'manual' })
  assert.equal(returned.status, 303)
  assert.equal((await cart(winner, '/orders/' + online.id)).data.paymentStatus, 'PENDING')
  assert.equal(await ipn(good), '00')
  assert.equal(await ipn(good), '02')
  assert.equal((await cart(winner, '/orders/' + online.id)).data.paymentStatus, 'PAID')
  assert.equal((await request('/products/' + onlineProduct.slug)).data.stock, 1)
  assert.equal((await adminCall('/admin/orders/' + online.id + '/status', 'PATCH', { status: 'CONFIRMED' })).status, 200)

  const expiring = await newOnlineOrder()
  assert.equal(await ipn(callback(expiring.payments[0], { vnp_ResponseCode: '24', vnp_TransactionStatus: '02', vnp_TransactionNo: '0' })), '00')
  assert.equal((await cart(winner, '/orders/' + expiring.id)).data.paymentStatus, 'CANCELLED')
  expectStatus(await cart(winner, '/payments/vnpay/' + expiring.id + '/create', 'POST'), 200)
  const retry = (await cart(winner, '/orders/' + expiring.id)).data
  assert.equal(retry.payments.length, 2)
  assert.equal(retry.payments[0].status, 'PENDING')
  const expired = callback(retry.payments[0], { vnp_ResponseCode: '11', vnp_TransactionStatus: '02', vnp_TransactionNo: '0' })
  assert.equal(await ipn(expired), '00')
  assert.equal(await ipn(expired), '02')
  assert.equal((await request('/products/' + onlineProduct.slug)).data.stock, 1)
  assert.equal(await ipn(callback(retry.payments[0], { vnp_TransactionNo: '10003' })), '00')
  const late = (await cart(winner, '/orders/' + expiring.id)).data
  assert.equal(late.status, 'CANCELLED')
  assert.equal(late.paymentStatus, 'EXPIRED')
  assert.equal(late.payments[0].applied, false)
  assert.ok(late.payments[0].reviewReason)
  const refundPath = '/admin/orders/' + online.id + '/payments/' + online.payments[0].id
  expectStatus(await adminCall(refundPath + '/refund-request', 'POST'), 200)
  expectStatus(await adminCall(refundPath + '/refund-record', 'POST', { reference: 'QA-REFUND-10001' }), 200)
  expectStatus(await adminCall(refundPath + '/refund-record', 'POST', { reference: 'QA-REFUND-10001' }), 200)
  assert.equal((await request('/products/' + onlineProduct.slug)).data.stock, 2)

  const newPassword = randomBytes(16).toString('hex')
  expectStatus(await cart(winner, '/auth/change-password', 'PATCH', { currentPassword: password, newPassword }), 200)
  assert.equal((await request('/auth/me', { cookie: winner.cookie })).status, 401)
  const loggedIn = await request('/auth/login', { method: 'POST', body: { email: winner.data.email, password: newPassword } })
  expectStatus(loggedIn, 200)
  expectStatus(await cart(loggedIn, '/auth/logout', 'POST'), 200)
  assert.equal((await request('/auth/me', { cookie: loggedIn.cookie })).status, 401)

  expectStatus(await adminCall('/admin/users/' + loser.data.id + '/status', 'PATCH', { isActive: false }), 200)
  assert.equal((await request('/auth/me', { cookie: loser.cookie })).status, 401)
})
