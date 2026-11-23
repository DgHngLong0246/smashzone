import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { checkoutCart, orderInclude, transitionOrder } from '../services/orders.js'
import { identifier, ok, pageOf, sendPage } from '../utils/http.js'
import { checkout, orderFilters, statusWrite } from '../validators/checkout.js'

const orderBy = [{ createdAt: 'desc' }, { id: 'desc' }]
const router = Router()
router.use(authenticate)
router.post('/', async (req, res) => ok(res, await checkoutCart(req.user.id, checkout.parse(req.body)), 201))
router.get('/my-orders', async (req, res) => {
  const { status, ...pagination } = orderFilters.parse(req.query)
  return sendPage(res, await pageOf(prisma.order, { ...pagination, where: { userId: req.user.id, status }, orderBy }))
})
router.get('/:id', async (req, res) => ok(res, await prisma.order.findUniqueOrThrow({
  where: { id: identifier.parse(req.params.id), userId: req.user.id }, include: orderInclude,
})))
router.patch('/:id/cancel', async (req, res) => ok(res, await transitionOrder(identifier.parse(req.params.id), 'CANCELLED', req.user.id)))

export const adminOrders = Router()
adminOrders.get('/', async (req, res) => {
  const { status, ...pagination } = orderFilters.parse(req.query)
  return sendPage(res, await pageOf(prisma.order, { ...pagination, where: { status }, orderBy }))
})
adminOrders.get('/:id', async (req, res) => ok(res, await prisma.order.findUniqueOrThrow({
  where: { id: identifier.parse(req.params.id) }, include: orderInclude,
})))
adminOrders.patch('/:id/status', async (req, res) => ok(res, await transitionOrder(
  identifier.parse(req.params.id), statusWrite.parse(req.body).status,
)))

export default router
