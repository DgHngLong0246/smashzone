import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate, adminOnly } from '../middleware/auth.js'
import { userSelect } from '../services/sessions.js'
import { HttpError, identifier, ok, paging, pageOf, search, sendPage } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { adminProducts } from './catalog.js'
import { adminOrders } from './orders.js'
import uploads from './uploads.js'

const router = Router()
router.use(authenticate, adminOnly)
router.use('/products', adminProducts)
router.use('/orders', adminOrders)
router.use('/uploads', uploads)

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

router.get('/dashboard', async (_req, res) => {
  const now = new Date()
  const months = Array.from({ length: 6 }, (_, index) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1)).toISOString().slice(0, 7))
  const [products, users, orders, pending, revenue, low, recentOrders, monthRows] = await Promise.all([
    prisma.product.count({ where: { isActive: true } }),
    prisma.user.count(),
    prisma.order.count(),
    prisma.order.count({ where: { status: 'PENDING' } }),
    prisma.order.aggregate({ where: { status: 'DELIVERED' }, _sum: { totalAmount: true } }),
    prisma.$queryRaw`
      WITH inventory AS (
        SELECT p.id, p.name,
          CASE WHEN COUNT(v.id) = 0 THEN p.stock ELSE COALESCE(SUM(v.stock) FILTER (WHERE v."isActive"), 0)::int END AS stock
        FROM "Product" p LEFT JOIN "ProductVariant" v ON v."productId" = p.id
        WHERE p."isActive" GROUP BY p.id
      )
      SELECT *, COUNT(*) OVER ()::int AS total FROM inventory
      WHERE stock <= 5 ORDER BY stock ASC, id ASC LIMIT 10
    `,
    prisma.order.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 5,
      select: { id: true, orderCode: true, status: true, totalAmount: true, createdAt: true },
    }),
    prisma.$queryRaw`
      SELECT to_char("deliveredAt", 'YYYY-MM') AS month, SUM("totalAmount") AS amount
      FROM "Order"
      WHERE status = 'DELIVERED' AND "deliveredAt" >= ${new Date(months[0] + '-01T00:00:00Z')}
      GROUP BY 1
    `,
  ])
  const income = new Map(monthRows.map(row => [row.month, row.amount]))
  return ok(res, {
    products, users, orders, pending, revenue: revenue._sum.totalAmount ?? '0',
    lowStockCount: low[0]?.total ?? 0,
    lowStock: low.map(({ total, ...row }) => row),
    recentOrders,
    monthlyRevenue: months.map(month => ({ month, amount: income.get(month) ?? '0' })),
  })
})

export default router
