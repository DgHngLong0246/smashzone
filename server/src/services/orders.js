import { randomUUID } from 'node:crypto'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { amountFor, findCart, usableStock } from './cart.js'

export const orderInclude = { items: { orderBy: { id: 'asc' } } }
const allowed = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
}

async function reserve(tx, item) {
  if (item.quantity > usableStock(item)) throw new HttpError(409, 'Không đủ tồn kho cho ' + item.product.name + '.')
  const where = { isActive: true, stock: { gte: item.quantity } }
  const data = { stock: { decrement: item.quantity } }
  const result = item.variantId
    ? await tx.productVariant.updateMany({ where: { ...where, id: item.variantId, productId: item.productId }, data })
    : await tx.product.updateMany({ where: { ...where, id: item.productId }, data })
  if (!result.count) throw new HttpError(409, 'Tồn kho vừa thay đổi. Vui lòng kiểm tra giỏ hàng.')
}

export function checkoutCart(userId, shipping) {
  return serializable(async tx => {
    const cart = await findCart(tx, userId)
    if (!cart?.items.length) throw new HttpError(409, 'Giỏ hàng đang trống.')
    const totals = amountFor(cart.items)
    if (totals.totalAmount.gt('999999999999.99')) throw new HttpError(400, 'Tổng tiền vượt giới hạn cho một đơn hàng.')
    // Lock inventory rows in a consistent order across checkouts.
    const items = [...cart.items].sort((a, b) => a.productId.localeCompare(b.productId) || (a.variantId ?? '').localeCompare(b.variantId ?? ''))
    for (const item of items) await reserve(tx, item)
    const order = await tx.order.create({
      data: {
        ...shipping, ...totals, userId, orderCode: 'SZ-' + randomUUID().replaceAll('-', '').toUpperCase(),
        items: { create: items.map(item => ({
          productId: item.productId, variantId: item.variantId, quantity: item.quantity,
          productName: item.product.name,
          variantLabel: item.variant ? Object.entries(item.variant.options).map(([name, value]) => name + ' ' + value).join(', ') : null,
          unitPrice: item.product.price, subtotal: item.product.price.mul(item.quantity),
        })) },
      },
      include: orderInclude,
    })
    await tx.cartItem.deleteMany({ where: { cartId: cart.id, id: { in: items.map(item => item.id) } } })
    return order
  })
}

export function transitionOrder(id, status, ownerId) {
  return serializable(async tx => {
    const order = await tx.order.findUniqueOrThrow({
      where: { id, ...(ownerId && { userId: ownerId }) }, include: orderInclude,
    })
    if (!allowed[order.status].includes(status)) throw new HttpError(409, 'Không thể chuyển trạng thái đơn hàng.')
    const result = await tx.order.updateMany({
      where: { id, status: order.status },
      data: { status, ...(status === 'DELIVERED' && { paymentStatus: 'PAID', deliveredAt: new Date() }) },
    })
    if (!result.count) throw new HttpError(409, 'Trạng thái đơn hàng đã thay đổi.')
    const items = [...order.items].sort((a, b) => a.productId.localeCompare(b.productId) || (a.variantId ?? '').localeCompare(b.variantId ?? ''))
    for (const item of items) {
      if (status === 'CANCELLED') {
        const data = { stock: { increment: item.quantity } }
        if (item.variantId) await tx.productVariant.update({ where: { id: item.variantId }, data })
        else await tx.product.update({ where: { id: item.productId }, data })
      }
      if (status === 'DELIVERED') {
        await tx.product.update({ where: { id: item.productId }, data: { soldCount: { increment: item.quantity } } })
      }
    }
    return tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude })
  })
}
