import { freeShippingMinimum, standardShippingFee } from '../../../shared/shipping.mjs'

export { freeShippingMinimum, standardShippingFee }

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
const dateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })
export const money = value => currency.format(value)
export const formatDate = value => date.format(new Date(value))
export const formatDateTime = value => dateTime.format(new Date(value))
export const statusLabels = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', SHIPPING: 'Đang giao', DELIVERED: 'Hoàn tất', CANCELLED: 'Đã hủy' }
export const variantLabel = variant => Object.entries(variant?.options ?? {}).map(([label, value]) => label + ' ' + value).join(', ')
export const cartLineKey = ({ productId, variantId }) => productId + ':' + (variantId || '')
export const unitPrice = line => line.stringing
  ? Number(line.variant?.price ?? line.product.price) + Number(line.stringing.fee)
  : line.variant?.price ?? line.product.price
export const paymentLabels = { PENDING: 'Chờ thanh toán', PAID: 'Đã thanh toán', FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy', EXPIRED: 'Hết hạn', REFUNDED: 'Đã hoàn tiền' }

export function checkoutTotals(lines) {
  const cents = lines.reduce((total, line) => total + Math.round(Number(unitPrice(line)) * 100) * line.quantity, 0)
  const subtotal = cents / 100
  const shippingFee = subtotal > 0 && subtotal < freeShippingMinimum ? standardShippingFee : 0
  return { subtotal, shippingFee, totalAmount: subtotal + shippingFee }
}
