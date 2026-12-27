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
import { checkoutCart, recordProductRefund, orderInclude, transitionOrder } from '../services/orders.js'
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
adminOrders.get('/', async (req, res) => {
  const { page, limit, ...filters } = orderFilters.parse(req.query)
  return sendPage(res, await pageOf(prisma.order, { page, limit, where: filtersFor(filters), orderBy }))
})
adminOrders.get('/:id', async (req, res) => ok(res, await prisma.order.findUniqueOrThrow({
  where: { id: identifier.parse(req.params.id) }, include: { ...orderInclude, productRefunds: true },
})))
adminOrders.post('/:id/product-refunds', async (req, res) => {
  const input = z.strictObject({
    reference: z.string().trim().min(4).max(120).toUpperCase(),
    recoveredCost: z.string().regex(/^\d{1,12}$/).default("0"),
    amount: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/),
  }).parse(req.body)
  return ok(res, await recordProductRefund(identifier.parse(req.params.id), input, req.user.id))
})
adminOrders.patch('/:id/status', async (req, res) => ok(res, await transitionOrder(
  identifier.parse(req.params.id), statusWrite.parse(req.body).status,
)))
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
