import './demo-env.js'
import { monthlyOrders, orderCount } from './demo-plan.js'
import assert from 'node:assert/strict'
import { prisma } from '../src/config/prisma.js'
import { analytics } from '../src/services/analytics.js'

try {
  const rows = await prisma.order.findMany({
    where: { orderCode: { startsWith: 'DEMO-SZ-' } },
    include: { items: true, payments: true },
  })
  assert.equal(rows.length, orderCount)
  const byMonth = new Map()
  for (const row of rows) {
    const month = new Date(+row.createdAt+7*3600000).toISOString().slice(0,7)
    byMonth.set(month,(byMonth.get(month)||0)+1)
  }
  assert.deepEqual([...byMonth].sort().map(([,n])=>n),monthlyOrders)
  console.log(Object.fromEntries([...byMonth].sort()))
  const sold = new Map()
  for (const order of rows) {
    const subtotal = order.items.reduce((n,i) => n + Number(i.unitPrice)*i.quantity,0)
    assert.equal(+order.subtotal,subtotal)
    assert.equal(+order.totalAmount,subtotal + Number(order.shippingFee) - order.discount)
    assert.ok(order.createdAt <= new Date())
    assert.ok(order.items.length >= 1 && order.items.length <= 5)
    if (order.paymentMethod === 'VNPAY') {
      assert.equal(order.payments.length,1)
      assert.equal(+order.payments[0].amount,+order.totalAmount)
    }
    if (order.status === 'DELIVERED') {
      assert.ok(order.deliveredAt >= order.createdAt && order.deliveredAt <= new Date())
      for (const i of order.items) sold.set(i.productId,(sold.get(i.productId)||0)+i.quantity)
    }
  }
  const products = await prisma.product.findMany({where:{isActive:true},include:{variants:true}})
  for (const p of products) {
    assert.ok(p.stock === 7 || p.stock === 8)
    assert.equal(p.soldCount,sold.get(p.id)||0)
    if (p.variants.length) assert.equal(p.stock,p.variants.reduce((n,v)=>n+v.stock,0))
  }
  const valid = rows.filter(o=>o.status==='DELIVERED' && o.paymentStatus==='PAID')
  const sum = valid.reduce((n,o)=>n+('salesRecognizedAt' in o ? o.subtotal-o.discount : +o.totalAmount),0)
  const result = await analytics()
  assert.equal(+result.lifetime,sum)
  assert.equal(Math.round(result.categories.reduce((n,c)=>n+Number(c.amount),0)),sum)
  assert.equal(result.units,valid.flatMap(o=>o.items).reduce((n,i)=>n+i.quantity,0))
  console.log({sales:sum,orders:rows.length,units:result.units,stock:products.reduce((n,p)=>n+p.stock,0),
    low:products.filter(p=>p.stock>0&&p.stock<=10).length,empty:products.filter(p=>!p.stock).length})
} finally {
  await prisma.$disconnect()
}
