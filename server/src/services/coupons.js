import { priceLines, allocation } from './pricing.js'
import { HttpError } from '../utils/http.js'

export async function couponTotals(db, totals, code, redeem = false, items, prices, shares) {
  if (!code) return totals
  prices ??= await priceLines(db, items)
  if (!redeem && code === 'SZ-BEST') {
    const now = new Date()
    const available = await db.coupon.findMany({ where: { isActive: true, expiresAt: { gt: now },
      minOrder: { lte: totals.subtotal }, used: { lt: db.coupon.fields.maxUses },
      OR: [{ startsAt: null }, { startsAt: { lte: now } }] } })
    const best = [{ code: 'SZ-KHO' }, ...available.filter(c => c.scope?.automatic !== false && !['SZ-BEST','SZ-KHO'].includes(c.code))].map(c => ({ code: c.code, ...allocation(items, prices, c) }))
      .sort((a,b) => b.total.cmp(a.total))[0]
    if (!best.total.gt(0)) return { ...totals, couponCode: null, discount: 0 }
    return { ...totals, discount: best.total, totalAmount: totals.totalAmount.sub(best.total), couponCode: best.code }
  }
  if (code === 'SZ-BEST') throw new HttpError(409, 'Hãy xác nhận mã được đề xuất trước khi đặt.')
  if (code === 'SZ-KHO') {
    const { total, parts } = allocation(items, prices, { code })
    if (!total.gt(0)) throw new HttpError(409, 'Không có sản phẩm đủ điều kiện giảm theo tồn kho.')
    shares?.push(...parts)
    return { ...totals, couponCode: code, discount: total, totalAmount: totals.totalAmount.sub(total) }
  }
  const now = new Date()
  const coupon = await db.coupon.findUnique({ where: { code } })
  if (!coupon?.isActive) throw new HttpError(409, 'Mã ưu đãi không tồn tại hoặc đã tắt.')
  if (coupon.startsAt && coupon.startsAt > now) throw new HttpError(409, 'Mã ưu đãi chưa đến ngày áp dụng.')
  if (coupon.expiresAt <= now) throw new HttpError(409, 'Mã ưu đãi đã hết hạn.')
  if (coupon.used >= coupon.maxUses) throw new HttpError(409, 'Mã ưu đãi đã hết lượt sử dụng.')
  if (totals.subtotal.lt(coupon.minOrder)) throw new HttpError(409, 'Đơn hàng chưa đủ giá trị tối thiểu để áp dụng mã.')
  const { total: discount, parts } = allocation(items, prices, coupon)
  if (!discount.gt(0)) throw new HttpError(409, 'Không có dòng hàng đủ điều kiện giảm thêm.')
  shares?.push(...parts)
  if (redeem) {
    // Checkout reads and increments the coupon in the same serializable transaction.
    const updated = await db.coupon.updateMany({ where: { code, used: { lt: coupon.maxUses } },
      data: { used: { increment: 1 } } })
    if (!updated.count) throw new HttpError(409, 'Mã ưu đãi đã hết lượt sử dụng.')
  }
  return { ...totals, couponCode: code, discount, totalAmount: totals.totalAmount.sub(discount) }
}
