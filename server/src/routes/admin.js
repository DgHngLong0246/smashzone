import { pricing } from './promotions.js'
import { analytics } from '../services/analytics.js'
import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate, adminOnly } from '../middleware/auth.js'
import { userSelect } from '../services/sessions.js'
import { HttpError, identifier, ok, paging, pageOf, search, sendPage } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { adminCategories, adminProducts } from './catalog.js'
import { adminOrders } from './orders.js'
import uploads from './uploads.js'
import { orderFilters } from '../validators/checkout.js'
import { adminShopping } from './shopping.js'

const router = Router()
router.use(authenticate, adminOnly)
router.use('/pricing', pricing)
router.use('/products', adminProducts)
router.use('/categories', adminCategories)
router.use('/orders', adminOrders)
router.use('/uploads', uploads)
router.use('/shopping', adminShopping)

router.get('/users', async (req, res) => {
  const { q, ...pagination } = paging.extend({ q: search }).parse(req.query)
  const where = q ? { OR: [
    { name: { contains: q, mode: 'insensitive' } },
    { email: { contains: q, mode: 'insensitive' } },
  ] } : undefined
  return sendPage(res, await pageOf(prisma.user, {
    ...pagination, where, select: userSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  }))
})

router.get('/users/:id', async (req, res) => ok(res, await prisma.user.findUniqueOrThrow({
  where: { id: identifier.parse(req.params.id) }, select: userSelect,
})))

router.patch('/users/:id/status', async (req, res) => {
  const id = identifier.parse(req.params.id)
  const { isActive } = z.strictObject({ isActive: z.boolean() }).parse(req.body)
  if (id === req.user.id) throw new HttpError(409, 'Bạn không thể khóa tài khoản đang sử dụng.')
  const user = await serializable(async tx => {
    const target = await tx.user.update({ where: { id }, data: { isActive }, select: userSelect })
    if (!isActive) await tx.session.deleteMany({ where: { userId: id } })
    return target
  })
  return ok(res, user)
})

router.get('/dashboard', async (req, res) => {
  const { from, to } = orderFilters.parse(req.query)
  const until = to && new Date(to.valueOf() + 86_400_000)
  const now = new Date((to ?? new Date()).valueOf() + 7 * 3_600_000)
  const first = from ? new Date(from.valueOf() + 7 * 3_600_000) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))
  const monthCount = (now.getUTCFullYear() - first.getUTCFullYear()) * 12 + now.getUTCMonth() - first.getUTCMonth() + 1
  if (monthCount > 24) throw new HttpError(400, 'Chọn khoảng báo cáo tối đa 24 tháng.')
  const months = Array.from({ length: Math.max(0, monthCount) }, (_, index) =>
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + index, 1)).toISOString().slice(0, 7))
  const between = { gte: from, lt: until }
  const dateSql = Prisma.sql`${from ? Prisma.sql`AND o."deliveredAt" >= (${from} AT TIME ZONE 'UTC')` : Prisma.empty}
    ${until ? Prisma.sql`AND o."deliveredAt" < (${until} AT TIME ZONE 'UTC')` : Prisma.empty}`
  const [insights, products, users, guestOrders, orderGroups, cod, online, transfers, low, recentOrders, sales, bestSellers] = await Promise.all([
    analytics(from, until, req.query.products === 'all'),
    prisma.product.count({ where: { isActive: true, category: { isActive: true } } }),
    prisma.user.count({ where: { role: 'USER' } }),
    prisma.order.count({ where: { userId: null, createdAt: between } }),
    prisma.order.groupBy({ by: ['status', 'paymentMethod'], where: { createdAt: between }, _count: { _all: true } }),
    prisma.order.aggregate({
      where: { status: 'DELIVERED', salesRecognizedAt: between, paymentMethod: 'COD', paymentStatus: 'PAID' },
      _count: true, _sum: { totalAmount: true },
    }),
    prisma.payment.aggregate({
      where: { status: 'PAID', applied: true, paidAt: between, order: { status: { not: 'CANCELLED' } } },
      _count: true, _sum: { amount: true },
    }),
    prisma.order.aggregate({
      where: { paymentMethod: 'VIETQR', paymentStatus: 'PAID', transferConfirmedAt: between, status: { not: 'CANCELLED' } },
      _count: true, _sum: { totalAmount: true },
    }),
    prisma.$queryRaw`
      WITH inventory AS (
        SELECT p.id, p.name, p."isBundle",
          CASE WHEN p."isBundle" THEN COALESCE((
            SELECT MIN((CASE WHEN NOT component."isActive" OR NOT cc."isActive" THEN 0
              WHEN bp."variantId" IS NULL THEN component.stock
              WHEN cv."isActive" THEN cv.stock ELSE 0 END) / bp.quantity)
            FROM "BundlePart" bp JOIN "Product" component ON component.id = bp."productId"
            JOIN "Category" cc ON cc.id = component."categoryId"
            LEFT JOIN "ProductVariant" cv ON cv.id = bp."variantId" WHERE bp."bundleId" = p.id
          ), 0) WHEN COUNT(v.id) = 0 THEN p.stock ELSE COALESCE(SUM(v.stock) FILTER (WHERE v."isActive"), 0)::int END AS stock
        FROM "Product" p LEFT JOIN "ProductVariant" v ON v."productId" = p.id
        JOIN "Category" c ON c.id = p."categoryId"
        WHERE p."isActive" AND c."isActive" GROUP BY p.id
      )
      SELECT COUNT(*) FILTER (WHERE stock BETWEEN 1 AND 10)::int AS total,
        COUNT(*) FILTER (WHERE stock = 0)::int AS empty,
        COALESCE(SUM(stock) FILTER (WHERE NOT "isBundle"),0)::int AS units,
        COALESCE((SELECT json_agg(list) FROM (
          SELECT id,name,stock FROM inventory WHERE stock BETWEEN 1 AND 10 ORDER BY stock,id LIMIT 10
        ) list),'[]') AS list FROM inventory
    `,
    prisma.order.findMany({
      where: { createdAt: between }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 5,
      select: { userId: true, recipientName: true, phone: true, shippingAddress: true, province: true, ward: true, reviewStage: true, _count: { select: { items: true } }, id: true, orderCode: true, status: true, totalAmount: true, createdAt: true, paymentMethod: true, paymentStatus: true },
    }),
    prisma.$queryRaw`
      WITH sales AS (
        SELECT to_char(o."salesRecognizedAt" + INTERVAL '7 hours', 'YYYY-MM') AS month,
          CASE WHEN o."paymentStatus" = 'REFUNDED' THEN 0
            ELSE GREATEST(0, o.subtotal - o.discount - COALESCE(r.amount, 0)) END AS amount
        FROM "Order" o
        LEFT JOIN LATERAL (
          SELECT SUM(amount) AS amount FROM "ProductRefund" WHERE "orderId" = o.id
        ) r ON true
        WHERE o.status = 'DELIVERED' AND o."salesRecognizedAt" IS NOT NULL
          ${from ? Prisma.sql`AND o."salesRecognizedAt" >= (${from} AT TIME ZONE 'UTC')` : Prisma.empty}
          ${until ? Prisma.sql`AND o."salesRecognizedAt" < (${until} AT TIME ZONE 'UTC')` : Prisma.empty}
      )
      SELECT month, COALESCE(SUM(amount), 0) AS amount, COUNT(*)::int AS count
      FROM sales GROUP BY GROUPING SETS ((month), ())
    `,
    prisma.$queryRaw`
      SELECT p.id, p.name, SUM(i.quantity)::int AS quantity
      FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId" JOIN "Product" p ON p.id = i."productId"
      WHERE o.status = 'DELIVERED' AND o."paymentStatus" <> 'REFUNDED' ${dateSql}
      GROUP BY p.id ORDER BY quantity DESC, p.id LIMIT 10
    `,
  ])
  const income = new Map(sales.map(row => [row.month, row]))
  const count = filter => orderGroups.filter(filter).reduce((total, row) => total + row._count._all, 0)
  const [placed,delivery,settled,refunds,holding,legacy,ready,transport,outstanding,received] = await Promise.all([
    prisma.order.aggregate({where:{createdAt:between},_sum:{totalAmount:true}}),
    prisma.order.aggregate({where:{salesRecognizedAt:between,status:'DELIVERED'},_sum:{shippingFee:true}}),
    prisma.settlement.aggregate({where:{status:'SETTLED',createdAt:between},_sum:{received:true}}),
    prisma.productRefund.aggregate({where:{recordedAt:between},_sum:{amount:true}}),
    prisma.collection.aggregate({where:{status:{not:'SETTLED'}},_sum:{amount:true}}),
    prisma.order.aggregate({where:{shipment:null,paymentMethod:'COD',paymentStatus:'PAID',salesRecognizedAt:between},_sum:{totalAmount:true}}),
    prisma.order.count({where:{shipment:null,status:'CONFIRMED',reviewStage:'READY'}}),
    prisma.shipment.groupBy({by:['status'],_count:true}),
    prisma.order.aggregate({where:{paymentMethod:'COD',paymentStatus:'PENDING',shipment:{status:{notIn:['RETURNING','HANDOVER','RETURNED','DELIVERED']}}},_sum:{totalAmount:true}}),
    prisma.collection.aggregate({where:{collectedAt:between},_sum:{amount:true}})
  ])
  const codCollected = cod._sum.totalAmount ?? new Prisma.Decimal(0)
  const onlineCollected = online._sum.amount ?? new Prisma.Decimal(0)
  const transferCollected = transfers._sum.totalAmount ?? new Prisma.Decimal(0)
  return ok(res, {
    dispatch:{ready,...Object.fromEntries(transport.map(s=>[s.status,s._count]))},
    shippingFinance:{outstanding:outstanding._sum.totalAmount??0,received:received._sum.amount??0,placed:placed._sum.totalAmount??0,shipping:delivery._sum.shippingFee??0,settled:settled._sum.received??0,
      refunds:refunds._sum.amount??0,holding:holding._sum.amount??0,legacy:legacy._sum.totalAmount??0},
    products, users, guestOrders, orders: count(() => true), pending: count(row => row.status === 'PENDING'),
    delivered: count(row => row.status === 'DELIVERED'), cancelled: count(row => row.status === 'CANCELLED'),
    revenue: income.get(null).amount, recognizedOrders: income.get(null).count,
    collected: codCollected.add(onlineCollected).add(transferCollected),
    codCollected, onlineCollected, codOrders: cod._count,
    onlineOrders: online._count, transferCollected,
    transferOrders: transfers._count, bestSellers,
    lowStockCount: low[0]?.total ?? 0,
    lowStock: low[0].list, stock: low[0].units, outOfStock: low[0].empty, insights,
    statuses: Object.fromEntries(['PENDING','CONFIRMED','SHIPPING','DELIVERED','CANCELLED']
      .map(status => [status, count(row => row.status === status)])),
    recentOrders,
    monthlyRevenue: months.map(month => ({ month, amount: income.get(month)?.amount ?? '0' })),
  })
})

export default router
