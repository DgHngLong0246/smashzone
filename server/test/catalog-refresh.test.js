import assert from 'node:assert/strict'
import { test } from 'node:test'
import bcrypt from 'bcrypt'
import { expectStatus, password, prisma, request } from './fixture.js'

test('catalog refresh preserves referenced products and supports admin editing and combined filters', async () => {
  const { seedCatalog } = await import('../prisma/seed.js')
  const category = await prisma.category.create({ data: { name: 'Cũ', slug: 'cu' } })
  const brand = await prisma.brand.create({ data: { name: 'Cũ', slug: 'cu' } })
  const oldProduct = { categoryId: category.id, brandId: brand.id, price: 10000, description: 'Sản phẩm cũ' }
  const [old, referenced] = await Promise.all([
    prisma.product.create({ data: { ...oldProduct, name: 'Cũ A', slug: 'cu-a',
      variants: { create: { sku: 'CU-A', options: { Màu: 'Trắng' } } } } }),
    prisma.product.create({ data: { ...oldProduct, name: 'Cũ B', slug: 'cu-b' } }),
  ])
  const buyer = await request('/auth/register', { method: 'POST', body: {
    name: 'Buyer Catalog', email: 'catalog-buyer@example.test', password,
  } })
  const user = expectStatus(buyer, 201)
  await prisma.wishlistItem.create({ data: { userId: user.id, productId: referenced.id } })
  await prisma.user.create({ data: { name: 'Admin Catalog', email: 'catalog-admin@example.test',
    passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' } })
  const admin = await request('/auth/login', { method: 'POST', body: { email: 'catalog-admin@example.test', password } })
  expectStatus(admin, 200)

  assert.deepEqual(await seedCatalog(), { imported: 72, deleted: 1, archived: 1 })
  assert.equal(await prisma.product.findUnique({ where: { id: old.id } }), null)
  assert.equal((await prisma.product.findUnique({ where: { id: referenced.id } })).isActive, false)
  const adminCall = (path, method = 'GET', body) => request(path, { method, body, cookie: admin.cookie })
  const all = await adminCall('/admin/products?visibility=all&limit=100')
  expectStatus(all, 200)
  assert.equal(all.meta.total, 72)
  const [draft] = all.data.filter(item => item.price === null)
  assert.equal(draft.name, 'Bộ gen bảo vệ khung vợt')
  assert.equal(draft.isActive, false)
  assert.equal((await adminCall('/products/' + draft.id, 'PATCH', { isActive: true })).status, 400)
  assert.equal((await request('/products/' + draft.slug)).status, 404)
  assert.equal((await request('/products')).meta.total, 71)
  const { enrichCatalogSpecs } = await import('../prisma/catalog-specs.js')
  assert.equal(await enrichCatalogSpecs(), 44)
  assert.equal(await enrichCatalogSpecs(), 0)
  const astrox = expectStatus(await request('/products/yonex-astrox-77-pro'), 200)
  assert.equal(astrox.modelCode, 'AX77-P')
  assert.equal(astrox.specifications['Lối chơi'], 'Công thủ toàn diện')
  assert.equal(astrox.specifications['Độ cứng'], 'Trung bình')

  const categories = expectStatus(await request('/categories'), 200).filter(item => item.slug !== 'cu')
  assert.deepEqual(categories.map(item => item._count.products), [10, 8, 10, 8, 8, 8, 8, 11])
  const garments = new URLSearchParams({ category: 'quan-ao-cau-long', attrs: 'garment=Áo&garment=Quần' })
  assert.equal((await request('/products?' + garments)).meta.total, 7)
  assert.equal((await request('/products?q=hai-yen')).meta.total, 2)

  const shoe = all.data.find(item => item.name === 'Yonex Aerus Z2')
  const update = { modelCode: 'Thử Z2', specifications: { 'Form giày': 'Wide', 'Kích cỡ': '42' },
    images: [{ imageUrl: '/images/category-1.jpg' }, { imageUrl: '/images/category-2.jpg' }] }
  assert.equal((await request('/products/' + shoe.id, { method: 'PATCH', body: update, cookie: buyer.cookie })).status, 403)
  assert.equal((await request('/admin/uploads/images', { method: 'POST', cookie: buyer.cookie })).status, 403)
  expectStatus(await adminCall('/products/' + shoe.id, 'PATCH', update), 200)
  await seedCatalog()
  assert.equal((await adminCall('/admin/products?visibility=all')).meta.total, 72)

  const query = new URLSearchParams({ category: 'giay-cau-long', q: 'thu z2', brands: 'yonex,victor', prices: '0,3',
    attrs: 'fit=Wide&fit=Slim&size=42', sort: 'price-desc' })
  const [result] = expectStatus(await request('/products?' + query), 200)
  assert.equal(result.id, shoe.id)
  assert.equal(result.images[0].imageUrl, update.images[0].imageUrl)
  const detail = expectStatus(await request('/products/' + shoe.slug), 200)
  assert.deepEqual(detail.images.map(item => item.imageUrl), update.images.map(item => item.imageUrl))
  assert.equal(detail.specifications['Form giày'], 'Wide')
  const facets = expectStatus(await request('/categories/giay-cau-long/facets'), 200)
  assert.deepEqual(facets.find(item => item.key === 'fit').values, ['Wide'])
  expectStatus(await adminCall('/products/' + draft.id, 'PATCH', { price: 500000, isActive: true }), 200)
  const inRange = await request('/products?q=bo-gen&prices=1')
  assert.equal(inRange.meta.total, 1)
  assert.equal((await request('/products?q=bo-gen&prices=0')).meta.total, 0)
})
