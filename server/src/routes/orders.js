import { processReview } from '../services/review.js'
import { rateLimit } from 'express-rate-limit'
import { beginGuest, guestCart, guestHash, guestOwner } from '../services/guest.js'
import { phone } from '../validators/auth.js'
import { cartLine, stringingSelections, couponCodeValue } from '../validators/checkout.js'
import { amountFor, applyStringing, usableStock } from '../services/cart.js'
import { couponTotals } from '../services/coupons.js'
import { presentProduct } from '../services/catalog.js'
import { HttpError } from '../utils/http.js'
import { startPayment } from '../services/payments.js'
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { checkoutCart, confirmCodCollection, orderInclude, recordProductRefund, transitionOrder } from '../services/orders.js'
import { reconcilePayment, recordRefund, requestRefund } from '../services/payments.js'
import { confirmBankTransfer } from '../services/vietqr.js'
import { identifier, ok, pageOf, sendPage } from '../utils/http.js'
import { checkout, orderFilters, statusWrite } from '../validators/checkout.js'

const orderBy = [{ createdAt: 'desc' }, { id: 'desc' }]
const router = Router()
function publicOrder(order) {
  const { transferReference, ...visible } = order
  visible.payments = order.payments.map(({ status, expiresAt, applied, reviewReason, providerTransactionNo }) =>
    ({ status, expiresAt, applied, reviewReason: Boolean(reviewReason), providerTransactionNo }))
  return visible
}
const guestItems = z.array(cartLine).min(1).max(50)
const limited = rateLimit({ windowMs: 60000, limit: 15, message: { success: false, message: 'Vui lòng thử lại sau một phút.' } })
router.use('/guest', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
router.post('/guest/session', limited, (req, res) => {
  beginGuest(req, res)
  ok(res, null)
})
router.post('/guest', limited, async (req, res) => {
  const { guestHash } = guestOwner(req)
  const body = checkout.omit({ itemIds: true, buyQuantity: true }).extend({
    guestItems, guestEmail: z.email().max(254).optional(), ward: z.string().trim().min(2).max(100),
    expected: checkout.shape.expected.unwrap(),
  }).parse(req.body)
  return ok(res, publicOrder(await checkoutCart(null, { ...body, guestHash }, req.ip)), 201)
})
router.post('/guest/quote', async (req, res) => {
  const body = z.strictObject({ guestItems, code: couponCodeValue.optional(), stringing: stringingSelections }).parse(req.body)
  const { items } = await guestCart(prisma, body.guestItems)
  const selected = applyStringing(items, body.stringing)
  if (body.code && selected.some(line => line.quantity > usableStock(line))) throw new HttpError(409, 'Sản phẩm không còn đủ tồn kho.')
  const totals = await couponTotals(prisma, amountFor(selected), body.code, false, selected)
  return ok(res, { ...totals, lines: items.map(item => ({
    ...item, product: presentProduct(item.product), available: usableStock(item) >= item.quantity,
  })) })
})
router.post('/guest/track', limited, async (req, res) => {
  const { code, number } = z.strictObject({ code: identifier, number: phone }).parse(req.body)
  const order = await prisma.order.findFirst({
    where: { orderCode: code.toUpperCase(), phone: number, userId: null },
    select: { status: true, id: true, guestHash: true },
  })
  if (!order) throw new HttpError(404, 'Không tìm thấy đơn khách với thông tin này.')
  return ok(res, { status: order.status, ...(order.guestHash === guestHash(req) && { id: order.id }) })
})
router.get('/guest/recover/:key', async (req, res) => ok(res, await prisma.order.findFirstOrThrow({
  where: { ...guestOwner(req), idempotencyKey: z.uuid().parse(req.params.key) },
  select: { id: true, paymentMethod: true, items: { select: { productId: true, variantId: true, quantity: true } } },
})))
router.get('/guest/:id', async (req, res) => ok(res, publicOrder(await prisma.order.findUniqueOrThrow({
  where: { id: identifier.parse(req.params.id), ...guestOwner(req) }, include: orderInclude,
}))))
router.patch('/guest/:id/cancel', async (req, res) =>
  ok(res, publicOrder(await transitionOrder(identifier.parse(req.params.id), 'CANCELLED', guestOwner(req)))))
router.post('/guest/:id/pay', async (req, res) =>
  ok(res, await startPayment(guestOwner(req), identifier.parse(req.params.id), req.ip)))
router.use(authenticate)
router.post('/', async (req, res) => ok(res, await checkoutCart(req.user.id, checkout.parse(req.body), req.ip), 201))

function filtersFor({ q, from, to, status, paymentMethod, paymentStatus }) {
  return {
    status, paymentMethod, paymentStatus,
    ...(q && { orderCode: { contains: q, mode: 'insensitive' } }),
    ...((from || to) && { createdAt: { gte: from, lt: to && new Date(to.valueOf() + 86_400_000) } }),
  }
}
router.get('/my-orders', async (req, res) => {
  const { page, limit, ...filters } = orderFilters.parse(req.query)
  return sendPage(res, await pageOf(prisma.order, { page, limit, where: { userId: req.user.id, ...filtersFor(filters) }, orderBy }))
})
router.get('/recover/:key', async (req, res) => ok(res, await prisma.order.findUniqueOrThrow({
  where: { userId_idempotencyKey: { userId: req.user.id, idempotencyKey: z.uuid().parse(req.params.key) } },
  select: { id: true, paymentMethod: true },
})))
router.get('/:id', async (req, res) => ok(res, await prisma.order.findUniqueOrThrow({
  where: { id: identifier.parse(req.params.id), userId: req.user.id }, include: orderInclude,
})))
router.patch('/:id/cancel', async (req, res) => ok(res, await transitionOrder(identifier.parse(req.params.id), 'CANCELLED', req.user.id)))

export const adminOrders = Router()
adminOrders.post('/:id/review', async (req, res) => {
  await processReview(identifier.parse(req.params.id), req.user.id, req.body)
  ok(res, null)
})
adminOrders.get('/summary', async (_req,res) => {
  const groups = await prisma.order.groupBy({ by: ['reviewStage'], _count: true })
  const overdue = await prisma.order.count({ where: { status: 'PENDING', OR: [
    { nextContactAt: { lte: new Date() } }, { holdUntil: { lte: new Date() } },
  ] } })
  ok(res, { ...Object.fromEntries(groups.map(g => [g.reviewStage, g._count])), overdue })
})
adminOrders.get('/', async (req, res) => {
  const { page, limit, ...filters } = orderFilters.parse(req.query)
  const { stage, customer, oldest } = z.object({ stage: z.enum(['NEW','CONTACT','CONFIRMED','PACKING','READY','SHIPPING','DELIVERED','CANCELLED','overdue','refund']).optional(),
    customer: z.enum(['guest','member']).optional(), oldest: z.literal('1').optional() }).parse(req.query)
  const where = filtersFor(filters)
  if (filters.q) {
    where.OR = [{ orderCode: where.orderCode }, { recipientName: where.orderCode }, { phone: where.orderCode }]
    delete where.orderCode
  }
  if (customer) where.userId = customer === 'guest' ? null : { not: null }
  if (stage === 'overdue') where.AND = [{ status: 'PENDING', OR: [{ nextContactAt: { lte: new Date() } }, { holdUntil: { lte: new Date() } }] }]
  else if (stage === 'refund') where.AND = [{ OR: [{ productRefunds: { some: {} } }, { paymentStatus: 'REFUNDED' }] }]
  else if (stage) where.reviewStage = stage
  return sendPage(res, await pageOf(prisma.order, { page, limit, where, include: { _count: { select: { items: true } } },
    orderBy: oldest ? [{ createdAt: 'asc' }, { id: 'asc' }] : orderBy }))
})
adminOrders.get('/:id', async (req, res) => {
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: identifier.parse(req.params.id) },
    include: { ...orderInclude, history: { orderBy: { createdAt: 'asc' } }, productRefunds: { orderBy: { recordedAt: 'desc' } } },
    omit: { confirmedBy: false },
  })
  const similar = await prisma.order.count({ where: { id: { not: order.id }, phone: order.phone, status: 'PENDING' } })
  const purchased = order.userId ? await prisma.order.count({ where: { userId: order.userId, status: 'DELIVERED' } }) : null
  const warnings = [
    similar && 'Có ' + similar + ' đơn khác cùng số điện thoại đang chờ.',
    order.paymentMethod === 'COD' && Number(order.totalAmount) >= 5000000 && 'COD từ 5 triệu đồng.',
    order.paymentMethod !== 'COD' && order.paymentStatus !== 'PAID' && 'Cần xác minh thanh toán.',
    order.items.some(i => i.quantity >= 10) && 'Có dòng từ 10 sản phẩm.',
    order.history.filter(h => h.action === 'CONTACT').length >= (Number(process.env.ORDER_CONTACT_LIMIT) || 3) && 'Đã tới ngưỡng số lần liên hệ.',
  ].filter(Boolean)
  return ok(res, { ...order, warnings, purchased })
})
adminOrders.patch('/:id/status', async (req, res) => ok(res, await transitionOrder(
  identifier.parse(req.params.id), statusWrite.parse(req.body).status, undefined, req.user.id,
)))
adminOrders.post('/:id/cod/confirm', async (req, res) =>
  ok(res, await confirmCodCollection(identifier.parse(req.params.id), req.user.id)))
adminOrders.post('/:id/product-refunds', async (req, res) => {
  const input = z.strictObject({
    reference: z.string().trim().min(4).max(120).toUpperCase(),
    recoveredCost: z.string().regex(/^\d{1,12}$/).default("0"),
    amount: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/),
  }).parse(req.body)
  return ok(res, await recordProductRefund(identifier.parse(req.params.id), input, req.user.id))
})
adminOrders.post('/:id/vietqr/confirm', async (req, res) => {
  const { reference } = z.strictObject({ reference: z.string().trim().min(4).max(120).toUpperCase() }).parse(req.body)
  await confirmBankTransfer(identifier.parse(req.params.id), reference, req.user.id)
  return ok(res, null)
})
adminOrders.post('/:id/payments/:paymentId/reconcile', async (req, res) => {
  await reconcilePayment(identifier.parse(req.params.id), identifier.parse(req.params.paymentId), req.ip)
  return ok(res, null)
})
adminOrders.post('/:id/payments/:paymentId/refund-request', async (req, res) => {
  await requestRefund(identifier.parse(req.params.id), identifier.parse(req.params.paymentId))
  return ok(res, null)
})
adminOrders.post('/:id/payments/:paymentId/refund-record', async (req, res) => {
  const { reference } = z.strictObject({ reference: z.string().trim().min(4).max(120) }).parse(req.body)
  await recordRefund(identifier.parse(req.params.id), identifier.parse(req.params.paymentId), reference)
  return ok(res, null)
})

export default router
