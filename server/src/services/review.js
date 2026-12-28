import { z } from 'zod'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { shippingFields } from '../validators/checkout.js'
import { changeOrder } from './orders.js'

const base = { version: z.iso.datetime(), note: z.string().trim().max(500).default('') }
const reason = z.string().trim().min(2).max(250)
const review = z.discriminatedUnion('action', [
  z.strictObject({ ...base, action: z.literal('CONTACT'), reason, next: z.iso.datetime() }),
  z.strictObject({ ...base, action: z.literal('CONFIRMED'), method: z.enum(['PHONE','MESSAGE','RECORD']), checked: z.literal(true) }),
  z.strictObject({ ...base, action: z.literal('CANCELLED'), reason }),
  z.strictObject({ ...base, action: z.enum(['PACKING','READY']) }),
  z.strictObject({ ...base, action: z.literal('EDIT'), reason, ...shippingFields,
    ward: z.string().trim().max(100), customerNote: z.string().trim().max(500), estimate: z.iso.datetime().nullable() }),
])
const messages = { CONTACT: 'Cửa hàng cần liên hệ để xác minh thông tin.', PACKING: 'Đang đóng gói',
  READY: 'Đã đóng gói, sẵn sàng giao', EDIT: 'Đã cập nhật thông tin giao hàng' }

export function processReview(id, actor, body) {
  const input = review.parse(body)
  const { action, version, note, reason } = input
  return serializable(async tx => {
    const order = await tx.order.findUniqueOrThrow({ where: { id } })
    if (order.updatedAt.toISOString() !== version || !['PENDING','CONFIRMED'].includes(order.status))
      throw new HttpError(409, 'Đơn đã thay đổi. Tải lại trước khi xử lý.')
    if (await tx.shipment.findUnique({where:{orderId:id}})) throw new HttpError(409,'Đã bàn giao điều phối.')
    const details = { note, reason: reason ?? null, method: input.method ?? null }
    if (action === 'CANCELLED' || action === 'CONFIRMED') {
      if (action === 'CONFIRMED' && order.status !== 'PENDING') throw new HttpError(409, 'Đơn đã được xác nhận.')
      await changeOrder(tx, id, action, undefined, actor, details)
      return
    }
    let data
    if (action === 'EDIT') {
      data = { recipientName: input.recipientName, phone: input.phone, shippingAddress: input.shippingAddress,
        province: input.province, ward: input.ward || null, note: input.customerNote, deliveryEstimate: input.estimate }
      details.before = Object.fromEntries(Object.keys(data).map(k => [k, order[k] instanceof Date ? order[k].toISOString() : order[k]]))
      details.after = data
    } else if (action === 'CONTACT' && order.status === 'PENDING') {
      if (new Date(input.next) <= new Date()) throw new HttpError(400, 'Chọn thời gian trong tương lai.')
      data = { reviewStage: action, nextContactAt: input.next }
      details.next = input.next
    } else if ((action === 'PACKING' && order.reviewStage === 'CONFIRMED') ||
               (action === 'READY' && order.reviewStage === 'PACKING')) {
      if (order.paymentMethod !== 'COD' && order.paymentStatus !== 'PAID')
        throw new HttpError(409, 'Cần xác minh thanh toán trước khi đóng gói.')
      data = { reviewStage: action }
    } else throw new HttpError(409, 'Bước xử lý không hợp lệ.')
    await tx.order.update({ where: { id }, data: { ...data, history: { create: {
      actor, action, message: messages[action], internal: details,
    } } } })
  })
}
