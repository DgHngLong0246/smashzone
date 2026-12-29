import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { HttpError } from '../utils/http.js'

export function vnpayConfig() {
  const { VNPAY_TMN_CODE: merchant, VNPAY_HASH_SECRET: secret, VNPAY_PAYMENT_URL: payment,
    VNPAY_RETURN_URL: callback, VNPAY_API_URL: query, VNPAY_RESULT_URL: result } = process.env
  if (!/^[a-z0-9]{8}$/i.test(merchant ?? '') || !secret) return null
  try {
    const urls = [payment, callback, query, result].map(value => new URL(value))
    if (urls.some(url => url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)) return null
    return { merchant, secret, payment, callback, query, result }
  } catch { return null }
}

// Keep IPN and reconciliation available for transactions already issued.
export function checkoutVnpayConfig() {
  const config = vnpayConfig()
  if (!config || process.env.VNPAY_CHECKOUT_ENABLED === 'false') return null
  const sandbox = new URL(config.payment).hostname === 'sandbox.vnpayment.vn'
  if (sandbox !== (new URL(config.query).hostname === 'sandbox.vnpayment.vn')) return null
  if (sandbox && process.env.NODE_ENV === 'production' && process.env.VNPAY_ALLOW_SANDBOX !== 'true') return null
  return config
}

export function requireCheckoutVnpay() {
  const config = checkoutVnpayConfig()
  if (!config) throw new HttpError(503, 'VNPAY tạm ngừng nhận thanh toán. Vui lòng chọn phương thức khác.')
  return config
}

export function requireVnpay() {
  const config = vnpayConfig()
  if (!config) throw new HttpError(503, 'Thanh toán VNPAY chưa được cấu hình.')
  return config
}

const encode = value => encodeURIComponent(value).replace(/%20/g, '+')
const id = () => randomUUID().replaceAll('-', '')
export const sign = (value, secret) => createHmac('sha512', secret).update(value).digest('hex')

export function paymentData(params) {
  return Object.keys(params).filter(key => key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType').sort()
    .map(key => encode(key) + '=' + encode(params[key])).join('&')
}

export function matchesHash(data, actual, secret) {
  return typeof actual === 'string' && /^[a-f\d]{128}$/i.test(actual)
    && timingSafeEqual(Buffer.from(sign(data, secret), 'hex'), Buffer.from(actual, 'hex'))
}

function gatewayDate(date) {
  return new Date(date.valueOf() + 7 * 3_600_000).toISOString().slice(0, 19).replace(/\D/g, '')
}

export function vnpayAmount(amount) {
  const scaled = amount.mul(100)
  if (!amount.isInteger() || amount.lt(5_000) || scaled.gt('999999999999')) {
    throw new HttpError(400, 'Số tiền VNPAY phải là số nguyên VND từ 5.000 ₫ trong giới hạn cổng thanh toán.')
  }
  return scaled.toFixed(0)
}

export function paymentDraft(amount, ip) {
  const createdAt = new Date()
  return {
    amount, transactionRef: id(), createdAt, expiresAt: new Date(createdAt.valueOf() + 15 * 60_000),
    requestIp: ip?.replace(/^::ffff:/, '') ?? '127.0.0.1',
  }
}

export function paymentUrl(payment, order, config) {
  const params = {
    vnp_Version: '2.1.0', vnp_Command: 'pay', vnp_TmnCode: config.merchant,
    vnp_TxnRef: payment.transactionRef, vnp_Amount: vnpayAmount(payment.amount), vnp_CurrCode: 'VND',
    vnp_Locale: 'vn', vnp_OrderType: 'other', vnp_OrderInfo: 'Thanh toan don ' + order.orderCode.replace(/[^a-z0-9]/gi, ''),
    vnp_ReturnUrl: config.callback, vnp_IpAddr: payment.requestIp,
    vnp_CreateDate: gatewayDate(payment.createdAt), vnp_ExpireDate: gatewayDate(payment.expiresAt),
  }
  const data = paymentData(params)
  return config.payment + '?' + data + '&vnp_SecureHash=' + sign(data, config.secret)
}

export function validCallback(query, config) {
  return Object.entries(query).every(([key, value]) => /^vnp_[a-zA-Z_]+$/.test(key) && typeof value === 'string' && value.length <= 1024)
    && query.vnp_TmnCode === config.merchant
    && /^[a-z\d]{1,100}$/i.test(query.vnp_TxnRef ?? '')
    && matchesHash(paymentData(query), query.vnp_SecureHash, config.secret)
}

const queryResponseFields = ['ResponseId', 'Command', 'ResponseCode', 'Message', 'TmnCode', 'TxnRef', 'Amount',
  'BankCode', 'PayDate', 'TransactionNo', 'TransactionType', 'TransactionStatus', 'OrderInfo', 'PromotionCode', 'PromotionAmount']

export async function queryVnpay(payment, order, ip, config) {
  const params = {
    vnp_RequestId: id(), vnp_Version: '2.1.0', vnp_Command: 'querydr', vnp_TmnCode: config.merchant,
    vnp_TxnRef: payment.transactionRef, vnp_TransactionDate: gatewayDate(payment.createdAt),
    vnp_CreateDate: gatewayDate(new Date()), vnp_IpAddr: ip,
    vnp_OrderInfo: 'Tra cuu don ' + order.orderCode.replace(/[^a-z0-9]/gi, ''),
  }
  const data = Object.values(params).join('|')
  let result
  try {
    const response = await fetch(config.query, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ ...params, vnp_SecureHash: sign(data, config.secret) }),
    })
    if (!response.ok) throw new Error('Gateway returned ' + response.status)
    result = await response.json()
  } catch {
    throw new HttpError(502, 'Chưa thể truy vấn giao dịch VNPAY.')
  }
  const values = queryResponseFields.map(field => result?.['vnp_' + field] ?? '')
  const signature = result?.vnp_SecureHash
  const validated = matchesHash(values.join('|'), signature, config.secret)
    || (values.slice(-2).every(value => value === '') && matchesHash(values.slice(0, -2).join('|'), signature, config.secret))
  if (!validated || result.vnp_Command !== 'querydr'
      || result.vnp_TmnCode !== config.merchant || result.vnp_TxnRef !== payment.transactionRef
      || result.vnp_TransactionType !== '01' || result.vnp_ResponseCode !== '00') {
    throw new HttpError(409, 'VNPAY chưa trả về kết quả thanh toán có thể đối soát.')
  }
  return result
}
