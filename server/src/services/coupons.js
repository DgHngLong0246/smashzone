import { Prisma } from '@prisma/client'
import { HttpError } from '../utils/http.js'

export async function couponTotals(db, totals, code, redeem = false) {
  if (!code) return totals
  const now = new Date()
  const coupon = await db.coupon.findUnique({ where: { code } })
  if (!coupon?.isActive || coupon.expiresAt <= now || coupon.used >= coupon.maxUses || totals.subtotal.lt(coupon.minOrder)) {
    throw new HttpError(409, 'Mã ưu đãi hết hạn, hết lượt hoặc đơn chưa đủ giá trị.')
  }
  const amount = coupon.percent ? totals.subtotal.mul(coupon.percent).div(100).toDecimalPlaces(2) : coupon.amount
  const discount = Prisma.Decimal.min(totals.subtotal, amount)
  if (redeem) {
    const updated = await db.coupon.updateMany({ where: { code, isActive: true, expiresAt: { gt: now }, used: { lt: coupon.maxUses } },
      data: { used: { increment: 1 } } })
    if (!updated.count) throw new HttpError(409, 'Mã ưu đãi vừa hết lượt.')
  }
  return { ...totals, couponCode: code, discount, totalAmount: totals.totalAmount.sub(discount) }
}
