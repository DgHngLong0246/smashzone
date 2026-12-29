import { Prisma } from '@prisma/client'
import { usableStock, unitPrice } from './cart.js'

const D = Prisma.Decimal
export const priceKey = line => JSON.stringify([line.productId, line.variantId ?? null])
const zero = new D(0)

// Fixed costs are per unit. A fee in basis points is charged on net revenue.
export function safeFloor(base, minimum, margin, fee = 0) {
  const keep = 10000 - fee
  if (keep <= margin * 100) return null
  return D.max(base.add(minimum).mul(10000).div(keep),
    base.mul(10000).div(keep - margin * 100)).ceil()
}

async function slowSales(db, rules) {
  const counts = new Map()
  const windows = new Set([...rules.values()].map(r => r.policy?.days).filter(Boolean))
  for (const days of windows) {
    const rows = await db.orderItem.groupBy({
      by: ['productId', 'variantId'], _sum: { quantity: true },
      where: { order: { status: 'DELIVERED', paymentStatus: 'PAID',
        salesRecognizedAt: { gte: new Date(Date.now() - days * 86400000) } } },
    })
    for (const row of rows) counts.set(days + priceKey(row), row._sum.quantity)
  }
  return counts
}

export async function priceLines(db, items, preview = []) {
  const keys = items.flatMap(i => [priceKey(i), ...(i.product.bundleParts ?? []).map(priceKey)])
  const rules = new Map((await db.priceRule.findMany({ where: { key: { in: keys } } })).map(r => [r.key, r]))
  for (const rule of preview) rules.set(rule.key, { ...rule, cost: rule.cost && new D(rule.cost), extra: new D(rule.extra) })
  const sold = await slowSales(db, rules)
  return items.map(item => {
    const key = priceKey(item)
    const rule = rules.get(key)
    const stock = usableStock(item)
    const price = item.variant?.price ?? item.product.price
    let cost = rule?.cost ?? null
    if (item.product.isBundle) {
      cost = item.product.bundleParts.length ? zero : null
      for (const part of item.product.bundleParts) {
        const component = rules.get(priceKey(part))
        if (!component?.cost) { cost = null; break }
        cost = cost.add(component.cost.add(component.extra).mul(part.quantity))
      }
    }
    const extra = rule?.extra ?? zero
    const base = cost?.add(extra)
    const policy = rule?.policy ?? {}
    const fee = policy.fee ?? 0
    const floor = base && rule ? safeFloor(base, rule.minimum, rule.margin, fee) : null
    const capacity = floor && price ? D.max(0, price.sub(floor).floor()) : zero
    const tiers = policy.tiers ?? [5, 15, 30, 50]
    const tier = tiers.filter(limit => stock > limit).length
    const percent = stock > 0 ? rule?.rates[tier] ?? 0 : 0
    const sale = item.product.originalPrice?.gt(price ?? 0)
    const proposal = price ? price.mul(percent).div(100).floor() : zero
    const oldEnough = !policy.age || (policy.restocked && Date.parse(policy.restocked + 'T00:00:00+07:00') <= Date.now() - policy.age * 86400000)
    const slow = !policy.days || (sold.get(policy.days + key) ?? 0) <= policy.sold
    const eligible = Boolean(rule?.enabled && price && stock >= Math.max(policy.minStock ?? 1, item.quantity ?? 1) &&
      oldEnough && slow && capacity.gt(0) && (!sale || rule.stack))
    const discount = eligible ? D.min(proposal, capacity) : zero
    const current = base && price ? price.sub(base).sub(price.mul(fee).div(10000).ceil()) : null
    const net = price?.sub(discount)
    const profit = base && net ? net.sub(base).sub(net.mul(fee).div(10000).ceil()) : null
    return { key, rule, cost, extra, fee, floor, capacity, stock, price, proposal, discount,
      current, profit, sale, eligible }
  })
}

// Return only amounts and code to customers. Accounting snapshots stay on the order lines.
export function allocation(items, prices, coupon) {
  const smart = coupon.code === 'SZ-KHO'
  const limits = prices.map((p, i) => {
    const line = items[i]
    if (smart) return p.eligible ? p.discount.mul(line.quantity) : zero
    // Manual coupons work without a pricing rule. Respect explicit SKU restrictions.
    if (p.rule && !p.eligible) return zero
    if (!p.price?.gt(0) || p.stock < line.quantity) return zero
    const scope = coupon.scope ?? {}
    if ((scope.products?.length && !scope.products.includes(line.productId)) ||
        (scope.categories?.length && !scope.categories.includes(line.product.categoryId)) ||
        (scope.brands?.length && !scope.brands.includes(line.product.brandId)) ||
        (scope.skus?.length && !scope.skus.includes(p.key)) ||
        p.stock < (scope.minStock ?? 1) || (p.sale && !scope.stack)) return zero
    const floor = p.cost ? safeFloor(p.cost.add(p.extra), D.max(p.rule?.minimum ?? 0, scope.minimum ?? 0),
      Math.max(p.rule?.margin ?? 0, scope.margin ?? 0), p.fee) : zero
    if (!floor) return zero
    const cap = D.max(0, p.price.sub(floor).floor()).mul(line.quantity)
    const gross = unitPrice(line).mul(line.quantity)
    return D.min(cap, coupon.percent ? gross.mul(coupon.percent).div(100).floor() : gross.floor())
  })
  const sum = limits.reduce((a,b) => a.add(b), zero)
  const total = D.min(sum, coupon.amount ?? sum, coupon.maxDiscount ?? sum).floor()
  let remaining = total
  let weight = sum
  const parts = limits.map(max => {
    const share = weight.gt(0) ? D.min(max, remaining.mul(max).div(weight).floor()) : zero
    weight = weight.sub(max)
    remaining = remaining.sub(share)
    return share
  })
  return { total, parts }
}

export function snapshot(item, price, discount = zero) {
  const gross = unitPrice(item).mul(item.quantity)
  const net = gross.sub(discount)
  const fees = net.mul(price.fee).div(10000).ceil()
  const service = new D(item.stringing?.fee ?? 0).mul(item.quantity)
  return {
    unitCost: price.cost?.toString() ?? null, extra: price.extra.toString(),
    unitPrice: price.price.toString(), service: service.toString(), fee: fees.toString(),
    quantity: item.quantity, gross: gross.toString(), discount: discount.toString(), net: net.toString(),
    profit: price.cost ? net.sub(fees).sub(price.cost.add(price.extra).mul(item.quantity)).toString() : null,
  }
}
