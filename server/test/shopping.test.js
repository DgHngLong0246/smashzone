import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import bcrypt from 'bcrypt'
import { expectStatus, password, prisma, request } from './fixture.js'

test('shopping tools, product composition, inventory snapshots and asset safety', async () => {
  process.env.VIETQR_IMAGE_URL = 'https://example.test/test-qr.png'
  const register = async email => {
    const result = await request('/auth/register', { method: 'POST', body: { name: 'Test Buyer', email, password } })
    expectStatus(result, 201)
    return result
  }
  const buyer = await register('buyer@example.test')
  const other = await register('other@example.test')
  await prisma.user.create({ data: { name: 'Admin QA', email: 'admin@example.test', passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })
  const admin = await request('/auth/login', { method: 'POST', body: { email: 'admin@example.test', password } })
  expectStatus(admin, 200)
  const call = (actor, path, method = 'GET', body) => request(path, { method, body, cookie: actor.cookie })
  const manage = (path, method, body) => call(admin, path, method, body)
  const shop = (path, method, body) => call(buyer, path, method, body)
  const checkout = body => shop('/orders', 'POST', { ...address, idempotencyKey: randomUUID(), ...body })
  const address = { recipientName: 'Test Buyer', phone: '0900000000', shippingAddress: '79 Test Address', province: 'Da Nang' }
  const addressPath = '/shopping/addresses'
  const first = expectStatus(await shop(addressPath, 'POST', address), 201)
  assert.equal(first.isDefault, true)
  const second = expectStatus(await shop(addressPath, 'POST', { ...address, shippingAddress: '11 New Street', isDefault: true }), 201)
  assert.equal((await shop(addressPath)).data.find(item => item.isDefault).id, second.id)
  assert.equal((await call(other, addressPath + '/' + second.id, 'PUT', address)).status, 404)
  expectStatus(await shop(addressPath + '/' + second.id, 'DELETE'), 200)
  assert.equal((await shop(addressPath)).data[0].isDefault, true)

  const category = expectStatus(await manage('/categories', 'POST', { name: 'Vợt cầu lông', sortOrder: 0, imageUrl: '/images/category-0.jpg' }), 201)
  const accessories = expectStatus(await manage('/categories', 'POST', { name: 'Phụ kiện thử nghiệm' }), 201)
  const brand = expectStatus(await manage('/brands', 'POST', { name: 'Hiệu thử nghiệm' }), 201)
  const defaults = { description: 'Sản phẩm dùng trong kiểm thử riêng.', price: 120000, brandId: brand.id, categoryId: category.id }
  const racket = expectStatus(await manage('/products', 'POST', { ...defaults, name: 'Vợt 4U', stock: 2,
    stringing: { min: 20, max: 28, fee: 25000, strings: ['Dây kiểm thử'] },
  }), 201)
  const grip = expectStatus(await manage('/products', 'POST', { ...defaults, name: 'Quấn cán', categoryId: accessories.id, price: 30000, stock: 3 }), 201)
  const combo = expectStatus(await manage('/products', 'POST', { ...defaults, name: 'Combo tập chơi', price: 160000,
    components: [{ productId: racket.id, quantity: 1 }, { productId: grip.id, quantity: 2 }],
  }), 201)
  assert.equal(combo.stock, 1)
  assert.equal((await request('/products?bundle=true&stock=available')).data[0].id, combo.id)
  expectStatus(await manage('/categories/' + accessories.id, 'PATCH', { isActive: false }), 200)
  assert.equal((await request('/products/' + grip.slug)).status, 404)
  assert.equal((await request('/products?bundle=true&stock=available')).data.length, 0)
  assert.ok((await manage('/admin/categories')).data.some(item => item.id === accessories.id && !item.isActive))
  expectStatus(await manage('/categories/' + accessories.id, 'PATCH', { isActive: true }), 200)

  const wishlist = '/shopping/wishlist/' + racket.id
  expectStatus(await shop(wishlist, 'PUT'), 200)
  expectStatus(await shop(wishlist, 'PUT'), 200)
  assert.equal((await shop('/shopping/wishlist')).data.length, 1)
  assert.equal((await call(other, wishlist)).data.saved, false)
  expectStatus(await shop(wishlist, 'DELETE'), 200)
  assert.equal((await shop('/shopping/wishlist')).data.length, 0)

  await prisma.priceRule.create({ data: { key: JSON.stringify([racket.id, null]), cost: 50000, extra: 0, minimum: 1, margin: 5, enabled: true, rates: [3,5,10,15,20] } })
  const coupon = { percent: 10, amount: null, minOrder: 100000, maxUses: 1, expiresAt: '2099-12-31', isActive: true }
  expectStatus(await manage('/admin/shopping/coupons/TEST-10', 'PUT', coupon), 200)
  expectStatus(await manage('/admin/shopping/coupons/EXPIRED', 'PUT', { ...coupon, expiresAt: '2020-01-01' }), 200)
  expectStatus(await manage('/admin/shopping/coupons/FUTURE', 'PUT', { ...coupon, startsAt: '2099-01-01' }), 200)
  expectStatus(await manage('/admin/shopping/coupons/CAP', 'PUT', { ...coupon, startsAt: '2020-01-01', maxDiscount: 5000 }), 200)
  expectStatus(await manage('/admin/shopping/coupons/MINIMUM', 'PUT', { ...coupon, minOrder: 200000 }), 200)
  expectStatus(await manage('/admin/shopping/coupons/DISABLED', 'PUT', { ...coupon, isActive: false }), 200)
  assert.equal((await call(other, '/admin/shopping/coupons/CAP', 'PUT', coupon)).status, 403)
  const add = async (productId, quantity = 1) => expectStatus(await shop('/cart/items', 'POST', { productId, quantity }), 201)
  const initialCart = await add(racket.id)
  const racketLine = initialCart.items.find(item => item.productId === racket.id)
  const payload = { itemIds: [racketLine.id], couponCode: 'TEST-10',
    stringing: [{ itemId: racketLine.id, type: 'Dây kiểm thử', tension: 25 }] }
  const previewCode = code => shop('/shopping/coupon-preview', 'POST', { code, itemIds: payload.itemIds, stringing: payload.stringing })
  for (const [code, message] of [['EXPIRED', /hết hạn/], ['FUTURE', /chưa đến ngày/], ['MINIMUM', /giá trị tối thiểu/], ['DISABLED', /đã tắt/]]) {
    const rejected = await checkout({ ...payload, couponCode: code })
    assert.equal(rejected.status, 409)
    assert.match(rejected.message, message)
  }
  assert.equal(expectStatus(await previewCode('CAP'), 200).discount, '5000')
  assert.equal((await prisma.coupon.findUniqueOrThrow({ where: { code: 'CAP' } })).used, 0)
  assert.equal((await checkout({ ...payload, stringing: [{ ...payload.stringing[0], tension: 35 }] })).status, 409)
  const preview = expectStatus(await shop('/shopping/coupon-preview', 'POST', {
    code: 'TEST-10', itemIds: payload.itemIds, stringing: payload.stringing,
  }), 200)
  assert.equal(preview.totalAmount, '160500')
  await add(combo.id)
  const orderPayload = { ...payload, idempotencyKey: randomUUID() }
  const [created, replay] = await Promise.all([checkout(orderPayload), checkout(orderPayload)])
  const purchase = expectStatus(created, 201)
  assert.equal(expectStatus(replay, 201).id, purchase.id)
  assert.equal((await prisma.coupon.findUniqueOrThrow({ where: { code: 'TEST-10' } })).used, 1)
  assert.equal(purchase.subtotal, '145000')
  assert.equal(purchase.discount, '14500')
  assert.equal(purchase.couponCode, 'TEST-10')
  assert.equal(purchase.totalAmount, preview.totalAmount)
  assert.equal(purchase.items[0].stringing.tension, 25)
  assert.deepEqual((await shop('/cart')).data.items.map(item => item.productId), [combo.id])
  const exhausted = await checkout({ couponCode: 'TEST-10' })
  assert.equal(exhausted.status, 409)
  assert.match(exhausted.message, /hết lượt/)
  expectStatus(await manage('/admin/shopping/coupons/TEST-10', 'PUT', { ...coupon, percent: 20 }), 200)
  assert.equal((await request('/products/' + racket.slug)).data.stock, 1)
  expectStatus(await shop(addressPath + '/' + first.id, 'PUT', { ...address, shippingAddress: '67 Revised Street' }), 200)
  const savedOrder = expectStatus(await shop('/orders/' + purchase.id), 200)
  assert.equal(savedOrder.shippingAddress, address.shippingAddress)
  assert.equal(savedOrder.discount, '14500')
  assert.equal(savedOrder.totalAmount, '160500')

  await add(racket.id)
  assert.equal((await checkout()).status, 409, 'bundle and standalone line share the last racket')
  const selected = (await shop('/cart')).data.items.find(item => item.productId === combo.id)
  const comboOrder = expectStatus(await checkout({ itemIds: [selected.id] }), 201)
  assert.equal(comboOrder.couponCode, null)
  assert.equal(comboOrder.discount, '0')
  assert.equal(comboOrder.items[0].inventory.length, 2)
  assert.equal((await request('/products/' + grip.slug)).data.stock, 1)
  expectStatus(await manage('/products/' + combo.id, 'PATCH', {
    components: [{ productId: racket.id, quantity: 1 }, { productId: grip.id, quantity: 1 }],
  }), 200)
  expectStatus(await shop('/orders/' + comboOrder.id + '/cancel', 'PATCH'), 200)
  assert.equal((await request('/products/' + grip.slug)).data.stock, 3)
  const otherCart = expectStatus(await call(other, '/cart/items', 'POST', { productId: grip.id, quantity: 2 }), 201)
  const buyOne = expectStatus(await call(other, '/orders', 'POST', {
    ...address, itemIds: [otherCart.items[0].id], buyQuantity: 1, idempotencyKey: randomUUID(),
  }), 201)
  assert.equal(buyOne.items[0].quantity, 1)
  assert.equal((await call(other, '/cart')).data.items[0].quantity, 1)
  const transfer = expectStatus(await call(other, '/orders', 'POST', {
    ...address, paymentMethod: 'VIETQR', idempotencyKey: randomUUID(),
  }), 201)
  assert.equal(transfer.paymentStatus, 'PENDING')
  assert.equal(transfer.transferQrUrl, process.env.VIETQR_IMAGE_URL)
  const transferPath = '/admin/orders/' + transfer.id
  expectStatus(await manage(transferPath + '/status', 'PATCH', { status: 'CONFIRMED' }), 200)
  assert.equal((await manage(transferPath + '/status', 'PATCH', { status: 'SHIPPING' })).status, 409)
  assert.equal((await call(other, transferPath + '/vietqr/confirm', 'POST', { reference: 'QA-VIETQR-01' })).status, 403)
  expectStatus(await manage(transferPath + '/vietqr/confirm', 'POST', { reference: 'QA-VIETQR-01' }), 200)
  expectStatus(await manage(transferPath + '/vietqr/confirm', 'POST', { reference: 'QA-VIETQR-01' }), 200)
  assert.equal((await call(other, '/orders/' + transfer.id)).data.paymentStatus, 'PAID')
  assert.equal((await call(other, '/orders/' + transfer.id + '/cancel', 'PATCH')).status, 409)
  expectStatus(await manage(transferPath + '/status', 'PATCH', { status: 'CONFIRMED' }), 200)

  const reviewPath = '/shopping/reviews/' + racket.id
  const review = { rating: 5, comment: 'Thông số phù hợp.' }
  assert.equal((await shop(reviewPath, 'PUT', review)).status, 403)
  assert.deepEqual(expectStatus(await shop(reviewPath + '/mine'), 200), { eligible: false, review: null })
  for (const status of ['CONFIRMED', 'SHIPPING', 'DELIVERED']) {
    expectStatus(await manage('/admin/orders/' + purchase.id + '/status', 'PATCH', { status }), 200)
  }
  expectStatus(await manage('/admin/orders/' + purchase.id + '/cod/confirm', 'POST'), 200)
  expectStatus(await shop(reviewPath, 'PUT', review), 200)
  assert.equal((await request(reviewPath)).meta.total, 1)
  const pending = (await manage('/admin/shopping/reviews')).data[0]
  assert.equal(pending.approved, true)
  expectStatus(await manage('/admin/shopping/reviews/' + pending.id, 'PATCH', { approved: true }), 200)
  assert.equal((await request(reviewPath)).meta.average, 5)
  expectStatus(await call(other, reviewPath, 'DELETE'), 200)
  assert.equal((await request(reviewPath)).meta.total, 1)
  assert.equal((await call(other, reviewPath, 'PUT', review)).status, 403)
  const revised = { rating: 4, comment: 'Đã cập nhật nhận xét.' }
  expectStatus(await shop(reviewPath, 'PUT', revised), 200)
  const mine = expectStatus(await shop(reviewPath + '/mine'), 200)
  assert.equal(mine.eligible, true)
  assert.equal(mine.review.id, pending.id)
  assert.equal(mine.review.comment, revised.comment)
  assert.equal(mine.review.rating, revised.rating)
  assert.equal((await request(reviewPath)).meta.average, 4)
  expectStatus(await shop(reviewPath, 'PUT', { ...review, rating: 1 }), 200)
  assert.equal((await request(reviewPath)).meta.average, 1)
  expectStatus(await shop(reviewPath, 'PUT', revised), 200)
  assert.equal((await request(reviewPath)).meta.total, 1)
  expectStatus(await manage('/admin/shopping/reviews/' + pending.id, 'PATCH', { approved: true }), 200)
  assert.equal((await request(reviewPath)).meta.average, 4)
  expectStatus(await manage('/admin/shopping/reviews/' + pending.id, 'PATCH', { approved: false }), 200)
  assert.equal((await request(reviewPath)).meta.average, null)
  assert.equal(expectStatus(await shop(reviewPath, 'PUT', review), 200).approved, false)
  assert.equal((await request(reviewPath)).meta.total, 0)
  expectStatus(await manage('/admin/shopping/reviews/' + pending.id, 'PATCH', { approved: true }), 200)
  assert.equal((await request(reviewPath)).meta.average, 5)
  expectStatus(await shop(reviewPath, 'DELETE'), 200)
  assert.equal(expectStatus(await shop(reviewPath + '/mine'), 200).review, null)
  assert.equal((await shop('/orders/my-orders?q=' + purchase.orderCode)).data.length, 1)
  const dashboard = expectStatus(await manage('/admin/dashboard'), 200)
  assert.equal(dashboard.collected, '220500')
  assert.equal(dashboard.transferCollected, '60000')
  assert.equal(dashboard.bestSellers[0].id, racket.id)
  const bestSellers = expectStatus(await request('/shopping/best-sellers?period=30'), 200)
  assert.deepEqual(bestSellers.map(item => item.id), [racket.id])
  assert.equal((await request('/shopping/best-sellers?period=invalid')).status, 400)
  const queued = expectStatus(await manage(transferPath + '/status', 'PATCH', { status: 'SHIPPING' }), 200)
  assert.equal(queued.salesRecognizedAt, null)
  const delivered = expectStatus(await manage(transferPath + '/status', 'PATCH', { status: 'DELIVERED' }), 200)
  assert.ok(delivered.salesRecognizedAt)
  assert.equal(expectStatus(await manage('/admin/dashboard'), 200).recognizedOrders, 2)

  const orphan = 'smashzone/products/test-orphan'
  const linked = 'smashzone/products/test-linked'
  const url = publicId => 'https://res.cloudinary.com/fixture/image/upload/v1/' + publicId + '.jpg'
  await prisma.uploadedImage.createMany({ data: [orphan, linked].map(publicId => ({
    publicId, imageUrl: url(publicId), touchedAt: new Date('2020-01-01'),
  })) })
  const bannerBody = { title: 'Banner QA', imageUrl: url(linked), link: '/products', sortOrder: 1, isActive: true }
  const banner = expectStatus(await manage('/admin/shopping/banners', 'POST', bannerBody), 201)
  assert.equal((await request('/shopping/banners')).data[0].id, banner.id)
  expectStatus(await manage('/admin/shopping/banners/' + banner.id, 'PUT', { ...bannerBody, isActive: false }), 200)
  assert.equal((await request('/shopping/banners')).data.length, 0)
  await prisma.uploadedImage.update({ where: { publicId: linked }, data: { touchedAt: new Date('2020-01-01') } })
  const { pruneImages } = await import('../src/services/images.js')
  assert.deepEqual(await pruneImages(), [orphan])

  const limited = expectStatus(await manage('/products', 'POST', { ...defaults, name: 'Vợt dùng mã giới hạn', stock: 2 }), 201)
  expectStatus(await manage('/admin/shopping/coupons/LAST-USE', 'PUT', { ...coupon, percent: null, amount: 30000 }), 200)
  await prisma.priceRule.create({ data: { key: JSON.stringify([limited.id, null]), cost: 50000, extra: 0, minimum: 1, margin: 5, enabled: true, rates: [3,5,10,15,20] } })
  const attempts = await Promise.all([buyer, other].map(async actor => {
    const cart = expectStatus(await call(actor, '/cart/items', 'POST', { productId: limited.id, quantity: 1 }), 201)
    const itemIds = [cart.items.find(item => item.productId === limited.id).id]
    return call(actor, '/orders', 'POST', { ...address, idempotencyKey: randomUUID(), itemIds, couponCode: 'LAST-USE' })
  }))
  assert.deepEqual(attempts.map(result => result.status).sort(), [201, 409])
  assert.equal(attempts.find(result => result.status === 201).data.discount, '30000')
  assert.match(attempts.find(result => result.status === 409).message, /hết lượt/)
  assert.equal((await prisma.coupon.findUniqueOrThrow({ where: { code: 'LAST-USE' } })).used, 1)
})
