import './demo-env.js'
import { customerCount, orderCount } from './demo-plan.js'
import { writeFile } from 'node:fs/promises'
import { prisma } from '../src/config/prisma.js'

// Export only synthetic sales fields. Do not publish the admin, credentials or contact details.
const date = value => new Date(+value + 7*3600000).toISOString().slice(0,10)
try {
  const products = await prisma.product.findMany({
    where: { isActive: true, catalogKey: { not: null } }, orderBy: { slug: 'asc' },
    select: { id:true, name:true, stock:true, category:{select:{name:true}}, brand:{select:{name:true}},
      variants:{select:{stock:true,isActive:true}} },
  })
  const customers = await prisma.user.findMany({
    where: { role:'USER', id:{startsWith:'demo-user-'}, email:{endsWith:'@example.test'} },
    select:{ id:true }, orderBy:{id:'asc'},
  })
  const orders = await prisma.order.findMany({
    where:{ orderCode:{startsWith:'DEMO-SZ-'}, note:'Dữ liệu mô phỏng' },
    orderBy:{createdAt:'desc'},
    select:{ orderCode:true, userId:true, createdAt:true, deliveredAt:true, status:true, paymentStatus:true,
      paymentMethod:true, subtotal:true, discount:true, totalAmount:true,
      items:{select:{productId:true,quantity:true,subtotal:true},orderBy:{id:'asc'}} },
  })
  if (orders.length!==orderCount || customers.length!==customerCount) throw Error('Không đúng bộ dữ liệu demo.')
  const productIds = new Map(products.map((p,i)=>[p.id,i]))
  const userIds = new Map(customers.map((u,i)=>[u.id,i+1]))
  const snapshot = {
    customers: customers.length,
    products: products.map(p=>({name:p.name,brand:p.brand.name,category:p.category.name,
      stock:p.variants.length ? p.variants.reduce((n,v)=>n+(v.isActive?v.stock:0),0) : p.stock})),
    orders: orders.map(o=>{
      if (!/^DEMO-SZ-\d{4}$/.test(o.orderCode) || !userIds.has(o.userId) || o.items.some(i=>!productIds.has(i.productId))) {
        throw Error('Đơn ngoài phạm vi demo.')
      }
      return { code:o.orderCode, customer:userIds.get(o.userId), placed:date(o.createdAt),
        delivered:o.deliveredAt && date(o.deliveredAt), status:o.status, payment:o.paymentStatus, method:o.paymentMethod,
        net:o.subtotal-o.discount, total:+o.totalAmount,
        items:o.items.map(i=>[productIds.get(i.productId),i.quantity,+i.subtotal]) }
    }),
  }
  snapshot.asOf = snapshot.orders.reduce((last,o)=>[last,o.placed,o.delivered||''].sort().at(-1),'')
  const output = new URL('../../client/src/pages/demo/snapshot.json', import.meta.url)
  await writeFile(output, JSON.stringify(snapshot)+'\n')
  console.log('Demo',snapshot.asOf,snapshot.orders.length)
} finally { await prisma.$disconnect() }
