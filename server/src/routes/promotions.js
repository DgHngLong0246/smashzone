import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { ok, HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { publicListInclude, presentProduct } from '../services/catalog.js'
import { allocation, priceLines } from '../services/pricing.js'

export const offers = Router()
export const pricing = Router()

async function inventory(db, publicOnly, preview) {
  const enabled = publicOnly ? await db.priceRule.findMany({ where: { enabled: true }, select: { key: true } }) : []
  if (publicOnly && !enabled.length) return []
  const products = await db.product.findMany({
    where: { archived: false, ...(publicOnly && { id: { in: enabled.map(r => JSON.parse(r.key)[0]) }, isActive: true, category: { isActive: true }, price: { not: null } }) },
    include: publicListInclude, orderBy: { name: 'asc' },
  })
  const items = products.flatMap(product => (product._count.variants ? product.variants : [null])
    .map(variant => ({ product, variant, productId: product.id, variantId: variant?.id ?? null })))
  const prices = await priceLines(db, items, preview)
  return items.map((line, i) => ({ ...line, ...prices[i] }))
}

offers.get('/', async (req, res) => {
  const compact = req.query.compact === '1'
  res.set('Cache-Control', 'no-store')
  const rows = await inventory(prisma, true)
  const now = new Date()
  const campaigns = await prisma.coupon.findMany({
    where: { isActive: true, expiresAt: { gt: now }, OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      used: { lt: prisma.coupon.fields.maxUses }, code: { notIn: ['SZ-KHO','SZ-BEST'] } },
    orderBy: { code: 'asc' },
  })
  const coupons = new Map()
  const deals = []
  for (const row of rows.filter(r => r.eligible)) {
    const { product, variantId, price, variant } = row
    const line = { ...row, quantity: 1 }
    let saving = row.discount
    let code = 'SZ-KHO'
    let expiresAt = null
    let minOrder = 0
    for (const c of campaigns) {
      const { total } = allocation([line], [row], c)
      if (!total.gt(0)) continue
      if (!compact) {
        const { amount, percent, maxDiscount } = c
        if (!coupons.has(c.code)) coupons.set(c.code, { code: c.code, amount, percent, maxDiscount,
          minOrder: c.minOrder, expiresAt: c.expiresAt, minStock: c.scope?.minStock ?? 1, matches: [] })
        coupons.get(c.code).matches.push({ id: product.id, sku: variant?.sku, name: product.name })
      }
      if (total.gt(saving) && price.gte(c.minOrder)) {
        saving = total
        code = c.code
        expiresAt = c.expiresAt
        minOrder = c.minOrder
      }
    }
    if (saving.gt(0)) deals.push({ product: compact ? { id: product.id } : presentProduct(product),
      variantId, sku: variant?.sku, code, expiresAt, minOrder, price, saving, final: price.sub(saving) })
  }
  ok(res, { deals, ...(!compact && { coupons: [...coupons.values()] }) })
})

pricing.get('/', async (req, res) => {
  res.set('Cache-Control', 'private, no-store')
  const days = Number(z.enum(['7','30','90']).default('30').parse(req.query.days))
  const salesByProduct = await prisma.orderItem.groupBy({
    by: ['productId', 'variantId'], _sum: { quantity: true },
    where: { order: { paymentStatus: 'PAID', status: 'DELIVERED', salesRecognizedAt: { gte: new Date(Date.now()-days*86400000) } } },
  })
  const sold = new Map(salesByProduct.map(i => [JSON.stringify([i.productId,i.variantId]), i._sum.quantity]))
  const rows = await inventory(prisma, false)
  const sales = await prisma.$queryRaw`
    WITH profits AS (
      SELECT o.id, bool_and((i.pricing->>'profit') IS NOT NULL) AS known,
        sum((i.pricing->>'profit')::numeric) AS amount
      FROM "Order" o JOIN "OrderItem" i ON o.id=i."orderId"
      WHERE o.status='DELIVERED' AND o."paymentStatus"='PAID' AND o."salesRecognizedAt" IS NOT NULL
      GROUP BY o.id
    )
    SELECT COALESCE(sum(amount - COALESCE((SELECT sum(r.amount - r."recoveredCost") FROM "ProductRefund" r WHERE r."orderId"=profits.id),0))
      FILTER (WHERE known),0) AS profit, count(*) FILTER (WHERE NOT known)::int AS unknown FROM profits`
  ok(res, { sales: sales[0], rows: rows.map(({ product, variant, ...row }) => ({
    ...row, categoryId: product.categoryId, brandId: product.brandId, name: product.name, sku: variant?.sku, bundle: product.isBundle, sold: sold.get(row.key) ?? 0,
    image: product.images[0]?.imageUrl, category: product.category.name, brand: product.brand?.name ?? 'Chưa phân loại',
  })) })
})

const currency = z.number().int().min(0).max(999999999999)
const settings = z.strictObject({
  key: z.string().max(255), cost: currency.positive().nullable(), minimum: currency, extra: currency,
  margin: z.number().int().min(0).max(99), enabled: z.boolean(), stack: z.boolean(),
  policy: z.strictObject({
    tiers: z.array(z.number().int().min(1).max(10000000)).length(4)
      .refine(t => t.every((n,i) => !i || n > t[i-1])).optional(),
    minStock: z.number().int().min(1), fee: z.number().int().min(0).max(9999),
    restocked: z.iso.date().refine(d => Date.parse(d + 'T00:00:00+07:00') <= Date.now()).nullable(),
    age: z.number().int().min(0).max(36500), days: z.union([z.literal(0),z.literal(7),z.literal(30),z.literal(90)]),
    sold: z.number().int().nonnegative(),
  }).optional(),
  rates: z.array(z.number().int().min(0).max(100)).length(5),
}).refine(r => (r.policy?.fee ?? 0) + r.margin * 100 < 10000, 'Tổng phí và biên phải dưới 100%.')
  .refine(r => !r.policy?.age || r.policy.restocked, 'Cần ngày nhập kho đã xác minh.')
  .refine(r => r.minimum > 0 || r.margin > 0, 'Cần lợi nhuận tối thiểu dương.')
pricing.post('/preview', async (req, res) => {
  const input = z.array(settings).min(1).max(100).parse(req.body)
  const selected = new Set(input.map(r => r.key))
  const rows = (await inventory(prisma, false, input)).filter(r => selected.has(r.key))
  ok(res, rows.map(r => ({ name: r.product.name, sku: r.variant?.sku, price: r.price, discount: r.discount, profit: r.profit })))
})
pricing.put('/', async (req, res) => {
  const input = z.array(settings).min(1).max(100).parse(req.body)
  await serializable(async tx => {
    const keys = new Set((await inventory(tx, false)).map(r => r.key))
    if (new Set(input.map(r => r.key)).size !== input.length) throw new HttpError(400, 'Trùng chính sách SKU.')
    for (const rule of input) {
      if (!keys.has(rule.key)) throw new HttpError(409, 'Sản phẩm đã thay đổi.')
      await tx.priceRule.upsert({ where: { key: rule.key }, create: rule, update: rule })
    }
  })
  ok(res, null)
})
