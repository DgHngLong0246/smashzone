import { prisma } from '../config/prisma.js'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { changeOrder } from './orders.js'
import { paymentDraft, paymentUrl, queryVnpay, requireCheckoutVnpay, requireVnpay, vnpayAmount } from './vnpay.js'

function paidDate(value) {
  const fields = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(value ?? ''))
  if (!fields) return new Date()
  const [, year, month, day, hour, minute, seconds] = fields
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${seconds}+07:00`)
  return Number.isNaN(date.valueOf()) ? new Date() : date
}

async function closeRefundedOrder(tx, order) {
  if (order.paymentStatus === 'REFUNDED' && ['PENDING', 'CONFIRMED'].includes(order.status)
      && !await tx.payment.count({ where: { orderId: order.id, status: 'PENDING' } })) {
    await changeOrder(tx, order.id, 'CANCELLED')
  }
}

export async function startPayment(userId, orderId, ip) {
  const config = requireCheckoutVnpay()
  const { order, payment } = await serializable(async tx => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId, ...(typeof userId === 'object' && userId ? userId : { userId }), paymentMethod: 'VNPAY' } })
    if (!['PENDING', 'CONFIRMED'].includes(order.status) || ['PAID', 'REFUNDED'].includes(order.paymentStatus)) throw new HttpError(409, 'Đơn hàng không còn chờ thanh toán.')
    const pending = await tx.payment.findFirst({ where: { orderId, status: 'PENDING' } })
    if (pending?.expiresAt <= new Date()) throw new HttpError(409, 'Giao dịch đã hết thời gian thao tác và đang chờ đối soát.')
    if (pending?.reviewReason) throw new HttpError(409, 'Giao dịch đang chờ đối soát.')
    if (pending) return { order, payment: pending }
    const payment = await tx.payment.create({ data: { orderId, ...paymentDraft(order.totalAmount, ip) } })
    await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'PENDING' } })
    return { order, payment }
  }, ['P2002'])
  return { paymentUrl: paymentUrl(payment, order, config) }
}

export function settlePayment(result, queried = false) {
  return serializable(async tx => {
    const payment = await tx.payment.findUnique({ where: { transactionRef: result.vnp_TxnRef }, include: { order: true } })
    if (!payment) return '01'
    if (String(result.vnp_Amount) !== vnpayAmount(payment.amount) || !payment.amount.eq(payment.order.totalAmount)) return '04'
    if (payment.status === 'PAID' || payment.status === 'REFUNDED') return '02'
    const { vnp_ResponseCode: responseCode, vnp_TransactionStatus: providerStatus } = result
    if (!/^\d{2}$/.test(responseCode ?? '') || !/^\d{2}$/.test(providerStatus ?? '')) return '99'
    const paid = responseCode === '00' && (providerStatus === '00' || (queried && providerStatus === '20'))
    if (paid && !/^\d{1,20}$/.test(String(result.vnp_TransactionNo ?? ''))) return '99'
    if (!paid && payment.status !== 'PENDING') return '02'

    const order = payment.order
    const alreadyPaid = ['PAID', 'REFUNDED'].includes(order.paymentStatus)
    const applicable = ['PENDING', 'CONFIRMED'].includes(order.status) && !alreadyPaid
    if (paid) {
      await tx.payment.update({ where: { id: payment.id }, data: {
        status: 'PAID', responseCode, providerStatus, paidAt: paidDate(result.vnp_PayDate), applied: applicable,
        providerTransactionNo: String(result.vnp_TransactionNo),
        reviewReason: applicable ? null : 'Giao dịch đến sau khi đơn đã hủy hoặc đã nhận một khoản thanh toán khác.',
      } })
      if (applicable) await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID' } })
      await closeRefundedOrder(tx, order)
      return '00'
    }

    if (responseCode === '07' || ['04', '07'].includes(providerStatus)
        || (providerStatus !== '02' && (queried || !['11', '24'].includes(responseCode)))) {
      await tx.payment.update({ where: { id: payment.id }, data: {
        responseCode, providerStatus, reviewReason: 'VNPAY chưa xác nhận kết quả cuối cùng.',
      } })
      return '00'
    }
    const expired = responseCode === '11' || (queried && payment.expiresAt <= new Date())
    const status = expired ? 'EXPIRED' : responseCode === '24' ? 'CANCELLED' : 'FAILED'
    await tx.payment.update({ where: { id: payment.id }, data: { status, responseCode, providerStatus, reviewReason: null } })
    if (applicable) {
      await tx.order.update({ where: { id: order.id }, data: { paymentStatus: status } })
      if (expired) await changeOrder(tx, order.id, 'CANCELLED')
    }
    await closeRefundedOrder(tx, order)
    return '00'
  })
}

export async function reconcilePayment(orderId, paymentId, ip) {
  const config = requireVnpay()
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId, orderId }, include: { order: true } })
  const result = await queryVnpay(payment, payment.order, ip, config)
  const status = await settlePayment(result, true)
  if (!['00', '02'].includes(status)) throw new HttpError(409, 'Kết quả đối soát không khớp với dữ liệu đơn hàng.')
}

export async function requestRefund(orderId, paymentId) {
  await serializable(async tx => {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId, orderId, status: 'PAID' } })
    await tx.payment.update({ where: { id: payment.id }, data: {
      reviewReason: payment.reviewReason ?? 'Đã yêu cầu hoàn tiền thủ công qua VNPAY.',
    } })
  })
}

export async function recordRefund(orderId, paymentId, reference) {
  return serializable(async tx => {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId, orderId } })
    if (payment.status === 'REFUNDED' && payment.refundReference === reference) return
    if (payment.applied && (await tx.productRefund.count({where:{orderId}}) || await tx.shipment.count({where:{orderId,status:{notIn:['RETURNED','DELIVERED']}}})))
      throw new HttpError(409,'Đang giao hoặc đã ghi nhận khoản hoàn sản phẩm.')
    if (payment.status !== 'PAID' || !payment.reviewReason) throw new HttpError(409, 'Giao dịch chưa có yêu cầu hoàn tiền hợp lệ.')
    await tx.payment.update({ where: { id: paymentId }, data: {
      status: 'REFUNDED', refundReference: reference, refundedAt: new Date(),
    } })
    if (!payment.applied) return
    const order = await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'REFUNDED' } })
    await closeRefundedOrder(tx, order)
  })
}
