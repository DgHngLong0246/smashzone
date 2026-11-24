import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { checkoutCart, orderInclude, transitionOrder } from '../services/orders.js'
import { reconcilePayment, recordRefund, requestRefund } from '../services/payments.js'
import { confirmBankTransfer } from '../services/vietqr.js'
import { identifier, ok, pageOf, sendPage } from '../utils/http.js'
import { checkout, orderFilters, statusWrite } from '../validators/checkout.js'

const orderBy = [{ createdAt: 'desc' }, { id: 'desc' }]
const router = Router()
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
  where: { id: identifier.parse(req.params.id) }, include: orderInclude,
})))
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
