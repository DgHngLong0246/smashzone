import { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { bundleParts, bundleStock, componentSnapshot, simpleStock } from './inventory.js'
import { freeShippingMinimum, standardShippingFee } from '../../../shared/shipping.mjs'

export const cartProduct = { category: { select: { isActive: true } }, _count: { select: { variants: true } }, bundleParts }

const include = {
  variant: true,
  product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 }, ...cartProduct } },
}

export const limitLines = 50

export function usableStock(item) {
  const { product, variant } = item
  if (product.isBundle) return product.isActive && product.category.isActive && !item.variantId ? bundleStock(product) : 0
  return simpleStock(product, variant, item.variantId)
}

export const unitPrice = item => (item.variant?.price ?? item.product.price).plus(item.stringing?.fee ?? 0)

export function applyStringing(items, selections) {
  const choices = new Map(selections.map(choice => [choice.itemId, choice]))
  if (selections.some(choice => !items.some(item => item.id === choice.itemId))) throw new HttpError(400, 'Mặt hàng căng dây phải nằm trong đơn.')
  return items.map(item => {
    const choice = choices.get(item.id)
    if (!choice) return item
    const rule = item.product.stringing
    if (!rule?.strings.includes(choice.type) || choice.tension < rule.min || choice.tension > rule.max) {
      throw new HttpError(409, 'Loại dây hoặc mức căng không còn khả dụng cho ' + item.product.name + '.')
    }
    return { ...item, stringing: { type: choice.type, tension: choice.tension, fee: rule.fee } }
  })
}

export function amountFor(items) {
  const subtotal = items.reduce((sum, item) => sum.plus(unitPrice(item).mul(item.quantity)), new Prisma.Decimal(0))
  const shippingFee = new Prisma.Decimal(subtotal.gt(0) && subtotal.lt(freeShippingMinimum) ? standardShippingFee : 0)
  return { subtotal, shippingFee, totalAmount: subtotal.plus(shippingFee) }
}

export async function findCart(db, userId) {
  return db.cart.findUnique({ where: { userId }, include: { items: { include, orderBy: { id: 'asc' } } } })
}

export function selectCheckoutItems(cart, itemIds, buyQuantity) {
  if (!cart?.items.length) throw new HttpError(409, 'Giỏ hàng đang trống.')
  if (buyQuantity && itemIds?.length !== 1) throw new HttpError(400, 'Mua ngay cần đúng một mặt hàng được chọn.')
  const selected = itemIds ? cart.items.filter(item => itemIds.includes(item.id)) : cart.items
  if (itemIds && (selected.length !== itemIds.length || selected.some(item => buyQuantity > item.quantity))) {
    throw new HttpError(409, 'Các mặt hàng đã chọn không còn đủ số lượng trong giỏ.')
  }
  if (selected.some(item => item.product.price === null)) throw new HttpError(409, 'Sản phẩm chưa có giá bán.')
  return buyQuantity ? selected.map(item => ({ ...item, quantity: buyQuantity, remaining: item.quantity - buyQuantity })) : selected
}

export async function cartView(userId) {
  const cart = await findCart(prisma, userId)
  const items = (cart?.items ?? []).map(item => {
    const { _count, bundleParts, ...product } = item.product
    const stock = usableStock(item)
    return { ...item, product: { ...product, stock, hasVariants: _count.variants > 0,
      ...(product.isBundle && { components: bundleParts.map(part => componentSnapshot(part)) }) }, available: item.quantity <= stock }
  })
  return { id: cart?.id ?? null, items, count: items.reduce((sum, item) => sum + item.quantity, 0), ...amountFor(items.filter(item => item.product.price !== null)) }
}

function cartWrite(work) {
  return serializable(work, ['P2002'])
}

async function addLine(tx, cart, input, merge = false) {
  const variantId = input.variantId ?? null
  const product = await tx.product.findUnique({ where: { id: input.productId }, include: cartProduct })
  const variant = variantId && await tx.productVariant.findUnique({ where: { id: variantId, productId: input.productId } })
  if (!product?.isActive || !product.category.isActive || (product._count.variants ? !variant?.isActive : variantId !== null)) {
    if (merge) return { ...input, appliedQuantity: 0 }
    throw new HttpError(409, 'Sản phẩm hoặc biến thể không còn bán.')
  }
  const old = await tx.cartItem.findFirst({ where: { cartId: cart.id, productId: input.productId, variantId } })
  const added = Math.min(input.quantity, Math.max(0, Math.min(99, usableStock({ product, variant, variantId })) - (old?.quantity ?? 0)))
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
