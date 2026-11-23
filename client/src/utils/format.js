const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
export const money = value => currency.format(value)
export const formatDate = value => date.format(new Date(value))
export const statusLabels = { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', SHIPPING: 'Đang giao', DELIVERED: 'Đã giao', CANCELLED: 'Đã hủy' }
export const variantLabel = variant => Object.entries(variant?.options ?? {}).map(([label, value]) => label + ' ' + value).join(', ')
