import { createHash, randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { guestCart } from "./guest.js"
import { amountFor, applyStringing, findCart, selectCheckoutItems, unitPrice, usableStock } from './cart.js'
import { paymentDraft, requireCheckoutVnpay, vnpayAmount } from './vnpay.js'
import { priceLines, snapshot } from './pricing.js'
import { couponTotals } from './coupons.js'
import { componentSnapshot } from './inventory.js'
import { vietqrImage } from './vietqr.js'

export const orderInclude = {
  shipment: { select: { tracking:true, status:true, eta:true, driver:{select:{user:{select:{name:true}}}} } },
  returns: true,
  history: { where:{action:{notIn:['SETTLEMENT','RESOLVE','COD_PAID']}}, orderBy: { createdAt: 'asc' }, select: { action: true, message: true, createdAt: true } },
  items: { orderBy: { id: 'asc' }, include: { product: { select: { slug: true } }, inventory: { orderBy: { id: 'asc' } } } },
  payments: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], omit: { requestIp: true } },
}
const allowed = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
}

async function reserve(tx, item) {
  const where = { isActive: true, stock: { gte: item.quantity } }
  const data = { stock: { decrement: item.quantity } }
  const result = item.variantId
    ? await tx.productVariant.updateMany({ where: { ...where, id: item.variantId, productId: item.productId }, data })
    : await tx.product.updateMany({ where: { ...where, id: item.productId }, data })
  if (!result.count) throw new HttpError(409, 'Tồn kho vừa thay đổi. Vui lòng kiểm tra giỏ hàng.')
}

export function inventoryFor(items) {
  const inventory = new Map()
  for (const item of items) {
    const key = item.productId + ':' + (item.variantId ?? '')
    const existing = inventory.get(key)
    inventory.set(key, { ...item, quantity: item.quantity + (existing?.quantity ?? 0) })
  }
  return [...inventory.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([, item]) => item)
}

export function checkoutCart(userId, { guestHash, guestItems, idempotencyKey, itemIds, buyQuantity, couponCode, stringing, expected, ...shipping }, ip) {
  const requestHash = createHash('sha256').update(JSON.stringify({
      ...shipping, guestItems, note: shipping.note || null, itemIds: itemIds?.toSorted(), couponCode, buyQuantity,
      ...(expected && { expected }),
      ...(stringing.length && { stringing: stringing.toSorted((left, right) => left.itemId.localeCompare(right.itemId)) }),
    })).digest('hex')
  return serializable(async tx => {
    const existing = await tx.order.findUnique({
      where: guestHash ? { guestHash_idempotencyKey: { guestHash, idempotencyKey } } : { userId_idempotencyKey: { userId, idempotencyKey } }, include: orderInclude, omit: { requestHash: false },
    })
    if (existing) {
      if (existing.requestHash !== requestHash) throw new HttpError(409, 'Mã đặt hàng đã được dùng cho yêu cầu khác.')
      const { requestHash: _hash, ...order } = existing
      return order
    }
    const cart = guestHash ? await guestCart(tx, guestItems) : await findCart(tx, userId)
    const selected = applyStringing(selectCheckoutItems(cart, itemIds, buyQuantity), stringing)
    const prices = await priceLines(tx, selected)
    if (prices.some(p => p.rule?.enabled && p.floor && p.price.lt(p.floor))) {
      throw new HttpError(409, 'Có sản phẩm cần cửa hàng kiểm tra lại giá bán. Vui lòng liên hệ hỗ trợ.')
    }
    const shares = []
    const totals = await couponTotals(tx, amountFor(selected), couponCode, true, selected, prices, shares)
    if (expected) {
      const reviewed = new Map(expected.items.map(item => [item.id, item]))
      if (reviewed.size !== selected.length || !totals.totalAmount.eq(expected.total) || selected.some(item => {
        const prior = reviewed.get(item.id)
        return !prior || (guestHash && prior.stock != null && prior.stock !== usableStock(item)) || prior.quantity !== item.quantity || !unitPrice(item).eq(prior.unitPrice)
      })) throw new HttpError(409, 'Giá, số lượng hoặc ưu đãi đã thay đổi. Vui lòng kiểm tra lại đơn hàng.')
    }
    if (totals.totalAmount.gt('999999999999.99')) throw new HttpError(400, 'Tổng tiền vượt giới hạn cho một đơn hàng.')
    const online = shipping.paymentMethod === 'VNPAY'
    const transferQrUrl = shipping.paymentMethod === 'VIETQR' ? vietqrImage() : null
    if (shipping.paymentMethod === 'VIETQR' && !transferQrUrl) throw new HttpError(503, 'Chuyển khoản VietQR chưa được cấu hình.')
    if (transferQrUrl && (!totals.totalAmount.isInteger() || totals.totalAmount.lte(0))) {
      throw new HttpError(400, 'Chuyển khoản VietQR cần số tiền nguyên VND lớn hơn 0. Vui lòng chọn COD cho đơn này.')
    }
    if (online) {
      requireCheckoutVnpay()
      vnpayAmount(totals.totalAmount)
    }
    const items = selected.map(item => {
      if (item.quantity > usableStock(item)) throw new HttpError(409, 'Không đủ tồn kho cho ' + item.product.name + '.')
      return { ...item, inventory: item.product.isBundle ? item.product.bundleParts.map(part => componentSnapshot(part, item.quantity)) : [] }
    })
    for (const item of inventoryFor(items.flatMap(item => item.inventory.length ? item.inventory : [item]))) await reserve(tx, item)
    const order = await tx.order.create({
      data: {
        holdUntil: new Date(Date.now() + (Number(process.env.ORDER_HOLD_HOURS) || 24) * 3600000),
        history: { create: { action: 'NEW', message: 'Đã tiếp nhận đơn, chờ cửa hàng xác nhận.' } },
        ...shipping, ...totals, userId, guestHash, idempotencyKey, requestHash, transferQrUrl, orderCode: 'SZ-' + randomUUID().replaceAll('-', '').toUpperCase(),
        ...(online && { payments: { create: paymentDraft(totals.totalAmount, ip) } }),
        items: { create: items.map((item, index) => ({
          pricing: snapshot(item, prices[index], shares[index]),
          productId: item.productId, variantId: item.variantId, quantity: item.quantity,
          productName: item.product.name,
          variantLabel: item.variant ? Object.entries(item.variant.options).map(([name, value]) => name + ' ' + value).join(', ') : null,
          sku: item.variant?.sku ?? null,
          ...(item.stringing && { stringing: item.stringing }),
          ...(item.inventory.length && { inventory: { create: item.inventory } }),
          unitPrice: unitPrice(item), subtotal: unitPrice(item).mul(item.quantity),
        })) },
      },
      include: orderInclude,
    })
    if (guestHash) return order
    if (items[0].remaining) {
      await tx.cartItem.update({ where: { id: items[0].id, cartId: cart.id }, data: { quantity: items[0].remaining } })
    } else await tx.cartItem.deleteMany({ where: { cartId: cart.id, id: { in: items.map(item => item.id) } } })
    return order
  }, ['P2002'])
}

export function transitionOrder(id, status, ownerId, adminId) {
  return serializable(tx => changeOrder(tx, id, status, ownerId, adminId))
}

export async function changeOrder(tx, id, status, ownerId, adminId, details, transport = false) {
  const omit = adminId ? { confirmedBy: false } : undefined
  const order = await tx.order.findUniqueOrThrow({
    where: { id, ...(typeof ownerId === "object" && ownerId ? ownerId : ownerId && { userId: ownerId }) }, include: orderInclude, omit,
  })
  if (!transport && (order.shipment || (status === 'SHIPPING' && order.reviewStage === 'READY'))) throw new HttpError(409, 'Vui lòng xử lý tại Quản lý vận chuyển.')
  if (status === 'CONFIRMED' && order.status === 'CONFIRMED' && adminId) return order
  if (!(transport && status === 'CANCELLED') && !allowed[order.status].includes(status)) throw new HttpError(409, 'Không thể chuyển trạng thái đơn hàng.')
  if (ownerId && order.status !== 'PENDING') throw new HttpError(409, 'Đơn đã được xác nhận. Vui lòng liên hệ cửa hàng.')
  if (status === 'SHIPPING' && (order.reviewStage === 'PACKING' || (order.reviewStage !== 'READY' && await tx.orderEvent.count({ where: { orderId: id, action: 'CONFIRMED', actor: { not: null }, internal: { path: ['method'], string_starts_with: '' } } })))) throw new HttpError(409, 'Chưa đóng gói xong.')
  const fulfillment = status === 'SHIPPING' || status === 'DELIVERED'
  if (!transport && order.paymentMethod === 'VIETQR' && (status === 'CANCELLED' ? order.paymentStatus === 'PAID' : fulfillment && order.paymentStatus !== 'PAID')) {
    throw new HttpError(409, 'Đối soát chuyển khoản trước khi xử lý. Đơn đã nhận tiền cần xử lý hoàn tiền trước khi hủy.')
  }
  if (order.paymentMethod === 'VNPAY') {
    if (!transport && status === 'CANCELLED' && (order.paymentStatus === 'PAID' || order.payments.some(payment => payment.status === 'PENDING'))) {
      throw new HttpError(409, 'Giao dịch cần được đối soát hoặc hoàn tiền trước khi hủy đơn.')
    }
    if (fulfillment && (order.paymentStatus !== 'PAID' || order.payments.some(payment => payment.applied && payment.reviewReason))) {
      throw new HttpError(409, 'Đơn VNPAY phải được xác minh thanh toán trước khi xử lý.')
    }
  }
  const result = await tx.order.updateMany({
    where: { id, status: order.status },
    data: {
      status, reviewStage: status, nextContactAt: null, holdUntil: null,
      ...(status === 'CONFIRMED' && { confirmedAt: new Date(), confirmedBy: adminId }),
      ...(status === 'DELIVERED' && { deliveredAt: new Date() }),
      ...(status === 'CANCELLED' && order.paymentStatus === 'PENDING' && { paymentStatus: 'CANCELLED' }),
    },
  })
  if (!result.count) throw new HttpError(409, 'Trạng thái đơn hàng đã thay đổi.')
  const labels = { CONFIRMED: 'Cửa hàng đã xác nhận đơn', SHIPPING: 'Đang giao hàng', DELIVERED: 'Đã giao hàng',
    CANCELLED: details?.reason || (ownerId ? 'Khách yêu cầu hủy đơn' : 'Đơn đã hủy') }
  await tx.orderEvent.create({ data: { orderId: id, action: status, message: labels[status],
    actor: adminId ?? (typeof ownerId === 'string' ? ownerId : null), internal: details } })
  if (status === 'CANCELLED') {
    if (order.couponCode && order.couponCode !== 'SZ-KHO') {
      await tx.coupon.updateMany({ where: { code: order.couponCode, used: { gt: 0 } }, data: { used: { decrement: 1 } } })
    }
    if (!details?.damaged) for (const item of inventoryFor(order.items.flatMap(item => item.inventory.length ? item.inventory : [item]))) {
      const data = { stock: { increment: item.quantity } }
      if (item.variantId) await tx.productVariant.update({ where: { id: item.variantId }, data })
      else await tx.product.update({ where: { id: item.productId }, data })
    }
  }
  if (status === 'DELIVERED') {
    for (const item of order.items.toSorted((a, b) => a.productId.localeCompare(b.productId))) {
      await tx.product.update({ where: { id: item.productId }, data: { soldCount: { increment: item.quantity } } })
    }
  }
  return tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude, omit })
}

export function confirmCodCollection(id, actor) {
  return serializable(async tx => {
    const order = await tx.order.findUniqueOrThrow({ where: { id } })
    if (await tx.shipment.findUnique({where:{orderId:id}})) throw new HttpError(409,'Đơn có vận đơn phải thu qua shipper.')
    if (order.paymentMethod !== 'COD' || order.status !== 'DELIVERED' || !['PENDING', 'PAID'].includes(order.paymentStatus)) {
      throw new HttpError(409, 'Chỉ xác nhận thu tiền cho đơn COD đã giao.')
    }
    if (order.paymentStatus === 'PAID') return order
    return tx.order.update({ where: { id }, data: {
      paymentStatus: 'PAID',
      history: { create: { actor, action: 'COD_PAID', message: 'Đã xác nhận thu tiền COD.' } },
    } })
  })
}

export function recordProductRefund(orderId, { reference, amount, recoveredCost = 0 }, recordedBy) {
  return serializable(tx => refundIn(tx,orderId,{reference,amount,recoveredCost},recordedBy), ['P2002'])
}
export async function refundIn(tx, orderId, {reference,amount,recoveredCost=0}, recordedBy) {
    const value = new Prisma.Decimal(amount)
    if (value.lte(0)) throw new HttpError(400, 'Số tiền hoàn phải lớn hơn 0.')
    const existing = await tx.productRefund.findUnique({ where: { orderId_reference: { orderId, reference } } })
    if (existing) {
      if (!existing.amount.eq(value) || !existing.recoveredCost.eq(recoveredCost)) throw new HttpError(409, 'Mã hoàn tiền đã được dùng với số tiền khác.')
      return existing
    }
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } })
    if (!order.salesRecognizedAt || order.paymentStatus !== 'PAID') {
      throw new HttpError(409, 'Chỉ ghi hoàn tiền sản phẩm cho đơn đã ghi nhận doanh số và còn số tiền có thể hoàn.')
    }
    const { _sum } = await tx.productRefund.aggregate({ where: { orderId }, _sum: { amount: true, recoveredCost: true } })
    const items = await tx.orderItem.findMany({ where: { orderId }, select: { pricing: true } })
    const capital = items.reduce((sum, i) => sum.add(new Prisma.Decimal(i.pricing?.unitCost ?? 0).mul(i.pricing?.quantity ?? 0)), new Prisma.Decimal(0))
    if (capital.lt(new Prisma.Decimal(recoveredCost).add(_sum.recoveredCost ?? 0))) {
      throw new HttpError(400, 'Giá trị thu hồi vượt vốn đã ghi nhận.')
    }
    if (value.add(_sum.amount ?? 0).gt(order.subtotal.sub(order.discount))) {
      throw new HttpError(400, 'Tổng tiền hoàn vượt quá tiền sản phẩm sau giảm giá.')
    }
    return tx.productRefund.create({ data: { orderId, reference, amount: value, recoveredCost, recordedBy } })
}
