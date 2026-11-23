import { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'

const include = {
  variant: true,
  product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 }, _count: { select: { variants: true } } } },
}

export const limitLines = 50

export function usableStock(item) {
  const { product, variant } = item
  if (!product.isActive) return 0
  if (product._count.variants) return variant?.isActive ? variant.stock : 0
  return variant ? 0 : product.stock
}

export function amountFor(items) {
  const subtotal = items.reduce((sum, item) => sum.plus(item.product.price.mul(item.quantity)), new Prisma.Decimal(0))
  const shippingFee = new Prisma.Decimal(subtotal.gt(0) && subtotal.lt(1_000_000) ? 30_000 : 0)
  return { subtotal, shippingFee, totalAmount: subtotal.plus(shippingFee) }
}

export async function findCart(db, userId) {
  return db.cart.findUnique({ where: { userId }, include: { items: { include, orderBy: { id: 'asc' } } } })
}

export async function cartView(userId) {
  const cart = await findCart(prisma, userId)
  const items = (cart?.items ?? []).map(item => {
    const { _count, ...product } = item.product
    const stock = usableStock(item)
    return { ...item, product: { ...product, stock, hasVariants: _count.variants > 0 }, available: item.quantity <= stock }
  })
  return { id: cart?.id ?? null, items, count: items.reduce((sum, item) => sum + item.quantity, 0), ...amountFor(items) }
}

function cartWrite(work) {
  return serializable(work, ['P2002'])
}

async function addLine(tx, cart, input, merge = false) {
  const variantId = input.variantId ?? null
  const product = await tx.product.findUnique({ where: { id: input.productId }, include: { _count: { select: { variants: true } } } })
  const variant = variantId && await tx.productVariant.findUnique({ where: { id: variantId, productId: input.productId } })
  if (!product?.isActive || (product._count.variants ? !variant?.isActive : variantId !== null)) {
    if (merge) return { ...input, appliedQuantity: 0 }
    throw new HttpError(409, 'Sản phẩm hoặc biến thể không còn bán.')
  }
  const old = await tx.cartItem.findFirst({ where: { cartId: cart.id, productId: input.productId, variantId } })
  const added = Math.min(input.quantity, Math.max(0, Math.min(99, usableStock({ product, variant })) - (old?.quantity ?? 0)))
  if (!merge && added !== input.quantity) throw new HttpError(409, 'Số lượng vượt quá tồn kho hoặc giới hạn mỗi dòng.')
  if (!added) return { ...input, appliedQuantity: 0 }
  if (old) await tx.cartItem.update({ where: { id: old.id }, data: { quantity: { increment: added } } })
  else {
    if (await tx.cartItem.count({ where: { cartId: cart.id } }) >= limitLines) {
      if (merge) return { ...input, appliedQuantity: 0 }
      throw new HttpError(409, 'Giỏ hàng đã đạt giới hạn số dòng.')
    }
    await tx.cartItem.create({ data: { cartId: cart.id, productId: input.productId, variantId, quantity: added } })
  }
  return { ...input, appliedQuantity: added }
}

export function addItems(userId, items, merge = false, mergeId) {
  return cartWrite(async tx => {
    const cart = await tx.cart.upsert({ where: { userId }, update: {}, create: { userId } })
    const receiptKey = mergeId && { cartId: cart.id, mergeId }
    if (receiptKey) {
      const receipt = await tx.cartMergeReceipt.findUnique({ where: { cartId_mergeId: receiptKey } })
      if (receipt) return receipt.changes
    }
    const changes = []
    for (const input of items) changes.push(await addLine(tx, cart, input, merge))
    if (receiptKey) await tx.cartMergeReceipt.create({ data: { ...receiptKey, changes } })
    return changes
  })
}

export function editItem(userId, id, quantity) {
  return cartWrite(async tx => {
    const item = await tx.cartItem.findUnique({
      where: { id, cart: { userId } }, include,
    })
    if (!item) throw new HttpError(404, 'Không tìm thấy dòng giỏ hàng.')
    if (quantity > item.quantity && quantity > usableStock(item)) throw new HttpError(409, 'Số lượng vượt quá tồn kho.')
    await tx.cartItem.update({ where: { id }, data: { quantity } })
  })
}
