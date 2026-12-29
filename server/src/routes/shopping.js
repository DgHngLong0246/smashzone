import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { identifier, ok, HttpError, paging, pageOf, sendPage } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { bestSellers, publicListInclude, presentProduct } from '../services/catalog.js'
import { amountFor, applyStringing, findCart, selectCheckoutItems, usableStock } from '../services/cart.js'
import { couponTotals } from '../services/coupons.js'
import { checkoutItemIds, checkoutQuantity, couponCodeValue, shippingFields, stringingSelections } from '../validators/checkout.js'
import { imageUrl } from '../validators/catalog.js'
import { touchImages } from '../services/images.js'

const router = Router()
const addressWrite = z.strictObject({ ...shippingFields, isDefault: z.boolean().default(false) })
const reviewWrite = z.strictObject({ rating: z.number().int().min(1).max(5), comment: z.string().trim().min(5).max(1500) })
const safeProduct = { isActive: true, category: { isActive: true } }
const addressSort = [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }]
const reviewSort = [{ createdAt: 'desc' }, { id: 'asc' }]
const ownerName = { select: { name: true } }
const reviewOwnerKey = (req) => ({ userId: req.user.id, productId: identifier.parse(req.params.productId) })
const deliveredItem = ({ userId, productId }) => prisma.orderItem.findFirst({
  where: { productId, order: { userId, status: 'DELIVERED' } }, select: { id: true },
})
const bannerOrder = [{ sortOrder: 'asc' }, { id: 'asc' }]
const bannerWrite = z.strictObject({
  title: z.string().trim().min(2).max(120), imageUrl,
  link: z.string().trim().max(2048).refine(value => /^\/(?!\/)[a-z0-9_./?&=+%#-]*$/i.test(value)),
  sortOrder: z.number().int().min(0).max(10000), isActive: z.boolean(),
})

router.get('/banners', async (_req, res) => ok(res, await prisma.banner.findMany({
  where: { isActive: true }, orderBy: bannerOrder, take: 5,
})))
router.get('/best-sellers', async (req, res) =>
  ok(res, await bestSellers(z.enum(['7', '30', '90', 'all']).default('30').parse(req.query.period))))

router.get('/reviews/:productId', async (req, res) => {
  const product = await prisma.product.findUniqueOrThrow({ where: { id: identifier.parse(req.params.productId), ...safeProduct }, select: { id: true } })
  const where = { productId: product.id, approved: true }
  const pagination = paging.parse(req.query)
  const [paged, ratings] = await prisma.$transaction(tx => Promise.all([
    pageOf(tx.review, { ...pagination, where, orderBy: reviewSort, include: { user: ownerName }, omit: { userId: true } }),
    tx.review.aggregate({ where, _avg: { rating: true } }),
  ]), { isolationLevel: 'RepeatableRead' })
  return ok(res, paged.items, 200, { ...paged.meta, average: ratings._avg.rating })
})
router.put('/reviews/:productId', authenticate, async (req, res) => {
  const key = reviewOwnerKey(req)
  const data = reviewWrite.parse(req.body)
  if (!(await deliveredItem(key))) throw new HttpError(403, 'Chỉ khách đã nhận sản phẩm mới có thể đánh giá.')
  const saved = await prisma.review.upsert({
    where: { userId_productId: key },
    create: { ...key, ...data, approved: true }, update: data,
    select: { approved: true },
  })
  return ok(res, saved)
})

router.use(authenticate)
router.get('/reviews/:productId/mine', async (req, res) => {
  const key = reviewOwnerKey(req)
  const [bought, review] = await Promise.all([
    deliveredItem(key),
    prisma.review.findUnique({
      where: { userId_productId: key }, select: { id: true, rating: true, comment: true, approved: true, updatedAt: true },
    }),
  ])
  return ok(res, { eligible: Boolean(bought), review })
})
router.delete('/reviews/:productId', async (req, res) => {
  await prisma.review.deleteMany({ where: reviewOwnerKey(req) })
  return ok(res, null)
})
router.get('/wishlist', async (req, res) => {
  const result = await pageOf(prisma.wishlistItem, {
    ...paging.parse(req.query), where: { userId: req.user.id, product: safeProduct },
    include: { product: { include: publicListInclude } }, orderBy: [{ createdAt: 'desc' }, { productId: 'asc' }],
  })
  return sendPage(res, { ...result, items: result.items.map(item => presentProduct(item.product)) })
})
router.get('/wishlist/:productId', async (req, res) => ok(res, {
  saved: Boolean(await prisma.wishlistItem.findUnique({ where: { userId_productId: {
    userId: req.user.id, productId: identifier.parse(req.params.productId),
  } }, select: { productId: true } })),
}))
router.put('/wishlist/:productId', async (req, res) => {
  const userId = req.user.id
  const productId = identifier.parse(req.params.productId)
  await prisma.product.findUniqueOrThrow({ where: { id: productId, ...safeProduct }, select: { id: true } })
  await prisma.wishlistItem.createMany({ data: { userId, productId }, skipDuplicates: true })
  return ok(res, null)
})
router.delete('/wishlist/:productId', async (req, res) => {
  await prisma.wishlistItem.deleteMany({ where: { userId: req.user.id, productId: identifier.parse(req.params.productId) } })
  return ok(res, null)
})

router.get('/addresses', async (req, res) => ok(res, await prisma.address.findMany({
  where: { userId: req.user.id }, orderBy: addressSort,
})))

function saveAddress(userId, id, { isDefault, ...fields }) {
  return serializable(async tx => {
    const where = { userId }
    const current = id ? await tx.address.findUniqueOrThrow({ where: { id, userId } }) : null
    if (!id && await tx.address.count({ where }) >= 20) throw new HttpError(409, 'Đã đạt giới hạn 20 địa chỉ.')
    const shouldDefault = isDefault || current?.isDefault || !await tx.address.count({ where })
    if (shouldDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } })
    const data = { ...fields, isDefault: shouldDefault }
    return id ? tx.address.update({ where: { id, userId }, data }) : tx.address.create({ data: { ...data, userId } })
  }, ['P2002'])
}
router.post('/addresses', async (req, res) => ok(res, await saveAddress(req.user.id, null, addressWrite.parse(req.body)), 201))
router.put('/addresses/:id', async (req, res) => ok(res, await saveAddress(req.user.id, identifier.parse(req.params.id), addressWrite.parse(req.body))))
router.delete('/addresses/:id', async (req, res) => {
  const userId = req.user.id
  await serializable(async tx => {
    const removed = await tx.address.delete({ where: { id: identifier.parse(req.params.id), userId } })
    if (removed.isDefault) {
      const next = await tx.address.findFirst({ where: { userId }, orderBy: addressSort })
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } })
    }
  }, ['P2002'])
  return ok(res, null)
})

router.post('/coupon-preview', async (req, res) => {
  const { code, itemIds, buyQuantity, stringing } = z.strictObject({
    code: couponCodeValue, itemIds: checkoutItemIds, buyQuantity: checkoutQuantity, stringing: stringingSelections,
  }).parse(req.body)
  const cart = await findCart(prisma, req.user.id)
  const selected = selectCheckoutItems(cart, itemIds, buyQuantity)
  if (selected.some(item => item.quantity > usableStock(item))) throw new HttpError(409, 'Giỏ hàng đã thay đổi.')
  const lines = applyStringing(selected, stringing)
  return ok(res, await couponTotals(prisma, amountFor(lines), code, false, lines))
})

const ids = z.array(z.string().min(1).max(255)).max(100)
const couponBody = z.strictObject({
  scope: z.strictObject({
    products: ids, categories: ids, brands: ids, skus: ids,
    minimum: z.number().int().min(0).max(1e11), margin: z.number().int().min(0).max(99),
    minStock: z.number().int().min(1), stack: z.boolean(), automatic: z.boolean(),
  }).optional(),
  percent: z.number().int().min(1).max(100).nullable(), amount: z.number().positive().max(1e10).nullable(),
  minOrder: z.number().min(0).max(1e10), maxUses: z.number().int().min(1).max(1e6),
  expiresAt: z.iso.date().transform(value => new Date(new Date(value + 'T00:00:00+07:00').valueOf() + 86_400_000)),
  startsAt: z.iso.date().transform(value => new Date(value + 'T00:00:00+07:00')).nullable().optional(),
  maxDiscount: z.number().min(0.01).max(1e10).nullable().optional(),
  isActive: z.boolean(),
}).refine(data => Boolean(data.percent) !== Boolean(data.amount), { message: 'Chọn đúng một loại giảm giá.' })
  .refine(data => !data.startsAt || data.startsAt < data.expiresAt, { message: 'Ngày bắt đầu phải trước hoặc trùng ngày hết hạn.' })
  .refine(data => !data.maxDiscount || data.percent, { message: 'Mức giảm tối đa chỉ áp dụng cho mã phần trăm.' })

export const adminShopping = Router()
adminShopping.get('/banners', async (req, res) => sendPage(res, await pageOf(prisma.banner, {
  ...paging.parse(req.query), orderBy: bannerOrder,
})))
adminShopping.post('/banners', async (req, res) => {
  const data = bannerWrite.parse(req.body)
  return ok(res, await serializable(async tx => {
    await touchImages(tx, [data])
    return tx.banner.create({ data })
  }), 201)
})
adminShopping.put('/banners/:id', async (req, res) => {
  const id = identifier.parse(req.params.id)
  const data = bannerWrite.parse(req.body)
  return ok(res, await serializable(async tx => {
    const old = await tx.banner.findUniqueOrThrow({ where: { id } })
    await touchImages(tx, [old, data])
    return tx.banner.update({ where: { id }, data })
  }))
})
adminShopping.delete('/banners/:id', async (req, res) => {
  const id = identifier.parse(req.params.id)
  await serializable(async tx => {
    const old = await tx.banner.findUniqueOrThrow({ where: { id } })
    await touchImages(tx, [old])
    await tx.banner.delete({ where: { id } })
  })
  return ok(res, null)
})
adminShopping.get('/coupons', async (req, res) => sendPage(res, await pageOf(prisma.coupon, {
  ...paging.parse(req.query), orderBy: { code: 'asc' },
})))
adminShopping.put('/coupons/:code', async (req, res) => {
  const code = couponCodeValue.parse(req.params.code)
  if (['SZ-KHO','SZ-BEST'].includes(code)) throw new HttpError(409, 'Mã dành riêng cho ưu đãi tồn kho.')
  const data = couponBody.parse(req.body)
  return ok(res, await serializable(async tx => {
    const existing = await tx.coupon.findUnique({ where: { code } })
    if (existing && existing.used > data.maxUses) throw new HttpError(409, 'Giới hạn thấp hơn số lượt đã sử dụng.')
    const values = { ...data, ...(!data.percent && { maxDiscount: null }) }
    return tx.coupon.upsert({ where: { code }, create: { code, ...values }, update: values })
  }, ['P2002']))
})
adminShopping.get('/reviews', async (req, res) => sendPage(res, await pageOf(prisma.review, {
  ...paging.parse(req.query), orderBy: [{ approved: 'asc' }, ...reviewSort], include: {
    user: ownerName, product: { select: { name: true, slug: true } },
  },
})))
adminShopping.patch('/reviews/:id', async (req, res) => {
  const data = z.strictObject({ approved: z.boolean() }).parse(req.body)
  await prisma.review.update({ where: { id: identifier.parse(req.params.id) }, data })
  return ok(res, null)
})
export default router
