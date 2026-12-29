import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { identifier, ok } from '../utils/http.js'
import { settlePayment, startPayment } from '../services/payments.js'
import { checkoutVnpayConfig, validCallback, vnpayAmount, vnpayConfig } from '../services/vnpay.js'
import { vietqrImage } from '../services/vietqr.js'

const router = Router()
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
router.get('/methods', (_req, res) => {
  const config = checkoutVnpayConfig()
  return ok(res, { vnpay: Boolean(config), vnpaySandbox: config?.sandbox ?? false, vietqr: Boolean(vietqrImage()), checkoutReview: true })
})
router.get('/vnpay/ipn', async (req, res) => {
  const config = vnpayConfig()
  if (!config) return res.json({ RspCode: '99', Message: 'Service unavailable' })
  if (!validCallback(req.query, config)) return res.json({ RspCode: '97', Message: 'Invalid signature' })
  try {
    const code = await settlePayment(req.query)
    const messages = { '00': 'Confirm Success', '01': 'Order not found', '02': 'Order already confirmed', '04': 'Invalid amount', '99': 'Unknown error' }
    return res.json({ RspCode: code, Message: messages[code] })
  } catch (error) {
    console.error('VNPAY IPN persistence failed:', error.code ?? error.name)
    return res.json({ RspCode: '99', Message: 'Unknown error' })
  }
})
router.get('/vnpay/return', async (req, res) => {
  const config = vnpayConfig()
  if (!config) return res.sendStatus(503)
  const destination = new URL(config.result)
  if (validCallback(req.query, config)) {
    const payment = await prisma.payment.findUnique({ where: { transactionRef: req.query.vnp_TxnRef } })
    if (payment && req.query.vnp_Amount === vnpayAmount(payment.amount)) {
      // The return URL only selects the owner-scoped view. Payment state comes from the server.
      destination.searchParams.set('order', payment.orderId)
      const order = await prisma.order.findUnique({ where: { id: payment.orderId }, select: { userId: true } })
      if (order && !order.userId) destination.searchParams.set('guest', '1')
    }
  }
  return res.redirect(303, destination.href)
})
router.post('/vnpay/:id/create', authenticate, async (req, res) =>
  ok(res, await startPayment(req.user.id, identifier.parse(req.params.id), req.ip)))

export default router
