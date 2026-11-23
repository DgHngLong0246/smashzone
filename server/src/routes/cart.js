import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { authenticate } from '../middleware/auth.js'
import { addItems, cartView, editItem } from '../services/cart.js'
import { identifier, HttpError, ok } from '../utils/http.js'
import { cartEdit, cartLine, cartMerge } from '../validators/checkout.js'

const router = Router()
router.use(authenticate)
router.get('/', async (req, res) => ok(res, await cartView(req.user.id)))
router.post('/items', async (req, res) => {
  await addItems(req.user.id, [cartLine.parse(req.body)])
  return ok(res, await cartView(req.user.id), 201)
})
router.post('/merge', async (req, res) => {
  const { items, mergeId } = cartMerge.parse(req.body)
  const changes = await addItems(req.user.id, items, true, mergeId)
  return ok(res, { cart: await cartView(req.user.id), changes })
})
router.patch('/items/:id', async (req, res) => {
  await editItem(req.user.id, identifier.parse(req.params.id), cartEdit.parse(req.body).quantity)
  return ok(res, await cartView(req.user.id))
})
router.delete('/items/:id', async (req, res) => {
  const result = await prisma.cartItem.deleteMany({ where: { id: identifier.parse(req.params.id), cart: { userId: req.user.id } } })
  if (!result.count) throw new HttpError(404, 'Không tìm thấy dòng giỏ hàng.')
  return ok(res, await cartView(req.user.id))
})

export default router
