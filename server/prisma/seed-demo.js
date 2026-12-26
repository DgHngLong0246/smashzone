import './demo-env.js'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { Prisma } from '@prisma/client'
import { prisma } from '../src/config/prisma.js'
import { seedCatalog } from './seed.js'
import { fillCatalog } from './fill-catalog.js'
import { freeShippingMinimum, standardShippingFee } from '../../shared/shipping.mjs'

const day = 86400000
const offset = 7 * 3600000
const today = Math.floor((Date.now() + offset) / day) * day - offset
const local = new Date(today + offset)
const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 11, 1) - offset
const count = 1000
let state = 783105
function random() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 4294967296
}
const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1))
const pick = list => list[int(0, list.length-1)]
const shuffle = list => {
  for (let i=list.length-1; i>0; i--) {
    const j = int(0, i)
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  return list
}
function weighted(list, weight) {
  const weights = list.map(weight)
  let r = random() * weights.reduce((a,b) => a+b, 0)
  return list.find((_,i) => (r -= weights[i]) < 0) ?? list.at(-1)
}

const ranges = [[25,120],[30,150],[50,200],[20,100],[100,500],[80,300],[50,400],[50,400]]
function inventory(products) {
  const variants = []
  for (const [index,p] of shuffle([...products]).entries()) {
    const group = p.category.sortOrder
    const [lo,hi] = /^Quần|^Váy/.test(p.name) ? [40,150] : /^Balo/.test(p.name) ? [20,80] : ranges[group]
    const ratio = Number(p.price) / Math.max(...products.filter(q => q.categoryId === p.categoryId).map(q => Number(q.price)))
    p.stock = index < 4 ? 0 : index < 11 ? int(1,10) : lo + Math.round((hi-lo) * (.6*random()+.4*(1-ratio)))
    p.soldCount = 0
    p.variants = []
    if (![1,2].includes(group)) continue
    const sizes = group === 1 ? ['38','39','40','41','42'] : ['S','M','L','XL']
    for (const [i,size] of sizes.entries()) {
      const sku = 'DEMO-' + index + '-' + size
      const variant = { id: sku, sku, productId: p.id, options: { size, color: index%2 ? 'Trắng' : 'Đen' },
        stock: Math.floor(p.stock/sizes.length) + Number(i < p.stock%sizes.length) }
      p.variants.push(variant)
      variants.push(variant)
    }
  }
  return variants
}

function calendar() {
  const days = []
  const lunar = new Intl.DateTimeFormat('en-US-u-ca-chinese', { timeZone: 'Asia/Ho_Chi_Minh', day: 'numeric', month: 'numeric' })
  for (let date=start; date<=today; date+=day) {
    const d = new Date(date+offset)
    const m = d.getUTCMonth()+1
    const peak = m >= 9 && d.getUTCDate() === m
    const tet = /^1\/(1|2|3)$/.test(lunar.format(date))
    const trend = [.74,.85,.81,.94,.88,1,.93,1.08,1.17,1.1,1.24,1.31][(m-local.getUTCMonth()+10)%12]
    const weight = trend * ([0,6].includes(d.getUTCDay()) ? 1.45 : 1) * (peak || tet ? 4 : 1)
    days.push({date,weight})
  }
  return days
}

const locations = ['Hà Nội','TP. Hồ Chí Minh','Đà Nẵng','Hải Phòng','Cần Thơ','Huế','Nghệ An','Đồng Nai','Khánh Hòa','Quảng Ninh']
function customers(passwordHash) {
  return Array.from({length:280}, (_,i) => ({
    id: 'demo-user-' + i, email: 'shopper' + i + '@example.test', passwordHash,
    name: [pick('Nguyễn Trần Lê Phạm Hoàng Bùi Đặng Đỗ Phan Võ Vũ Cao'.split(' ')),
      pick('Minh Hải Thu Ngọc Quang Khánh Thanh Gia Bảo'.split(' ')),
      pick('An Bình Trang Long Dũng Anh Mai Huy Linh Thảo Sơn Khang Kiên Vy Phúc Hà Nam'.split(' '))].join(' '),
    phone: '000' + String(i).padStart(7,'0'), createdAt: new Date(today),
  }))
}

function generate(products, users) {
  const orders = [], items = [], payments = [], snapshots = []
  const days = calendar()
  const statuses = shuffle(['DELIVERED','SHIPPING','CONFIRMED','PENDING','CANCELLED','REFUND']
    .flatMap((status,i) => Array([750,80,60,50,40,20][i]).fill(status)))
  let coupons = 0, delivered = 0
  for (const [index,type] of statuses.entries()) {
    const id = 'DEMO-SZ-' + String(index+1).padStart(4,'0')
    const user = users[index] ?? users[Math.floor(random() ** 1.8 * users.length)]
    const refund = type === 'REFUND'
    const status = refund ? 'DELIVERED' : type
    const done = status === 'DELIVERED'
    const cancelled = status === 'CANCELLED'
    const open = !done && !cancelled
    const base = open ? today - int(0,status === 'SHIPPING' ? 12 : 6)*day :
      !refund && done && delivered++ < 4 ? today - (delivered > 2 ? day : 0) : weighted(days,d => d.weight).date
    const time = base + Math.floor(random()*Math.min(day-1, Date.now()-base))
    const age = done ? int(1,4)*day : status === 'PENDING' ? 0 : int(1,6)*3600000
    const createdAt = new Date(Math.max(start,time-age))
    if (createdAt < user.createdAt) user.createdAt = new Date(createdAt.valueOf()-int(0,15)*day)
    const confirmedAt = new Date(Math.min(time,createdAt.valueOf()+3600000))
    const deliveredAt = done ? new Date(time) : null
    const province = locations[Number(user.id.split('-').at(-1))%locations.length]
    const pool = [...products]
    let subtotal = 0
    const lines = pick([1,1,1,2,2,2,2,3,3,4,5])
    for (let i=0;i<lines;i++) {
      const product = weighted(pool, p => (['Yonex','Victor','Li-Ning','Mizuno','Kawasaki','Apacs'].includes(p.brand?.name) ? 1.55 : 1)
        * (p.images.length ? 1.4 : 1) * (i && p.price > 1500000 ? .16 : 1))
      pool.splice(pool.indexOf(product),1)
      const variant = product.variants.length ? pick(product.variants) : null
      const quantity = product.price < 500000 ? pick([1,1,2,2,3]) : 1
      const unitPrice = Number(product.price)
      const line = { id: id+'-'+i, orderId:id, productId:product.id, productName:product.name,
        quantity, unitPrice, subtotal:unitPrice*quantity, variantId:variant?.id, sku:variant?.sku,
        variantLabel:variant && Object.values(variant.options).join(' · ') }
      items.push(line)
      snapshots.push({ orderItemId:line.id, productId:product.id, variantId:variant?.id, quantity, label:product.name })
      subtotal += line.subtotal
      if (done) product.soldCount += quantity
    }
    const shippingFee = subtotal < freeShippingMinimum ? standardShippingFee : 0
    const discount = !cancelled && index%7 === 0 ? Math.min(50000,subtotal) : 0
    if (discount) coupons++
    const totalAmount = subtotal + shippingFee - discount
    const paymentMethod = refund ? 'VNPAY' : cancelled || status === 'PENDING' ? 'COD' : pick(['COD','COD','VNPAY','VIETQR'])
    const paymentStatus = refund ? 'REFUNDED' : cancelled ? 'CANCELLED' : done || paymentMethod !== 'COD' ? 'PAID' : 'PENDING'
    const paidAt = new Date(Math.min(time,createdAt.valueOf()+300000))
    orders.push({id,orderCode:id,userId:user.id,recipientName:user.name,phone:user.phone,province,
      shippingAddress:'Khu mô phỏng '+(index%60+1)+', '+province,note:'Dữ liệu mô phỏng',
      subtotal,shippingFee,totalAmount,discount,couponCode:discount ? 'DEMO50' : null,status,paymentMethod,paymentStatus,
      createdAt,updatedAt:new Date(time),deliveredAt,
      ...(Prisma.ProductRefundScalarFieldEnum && {salesRecognizedAt:deliveredAt,
        ...(!cancelled && status !== 'PENDING' && {confirmedAt,confirmedBy:'demo-admin'})}),
      ...(paymentMethod === 'VIETQR' && {transferConfirmedAt:paidAt,transferConfirmedBy:'demo-admin',transferReference:id})})
    if (paymentMethod === 'VNPAY') payments.push({ orderId:id,transactionRef:id,providerTransactionNo:id,
      amount:totalAmount,status:paymentStatus,applied:true,requestIp:'127.0.0.1',createdAt,paidAt,
      expiresAt:new Date(createdAt.valueOf()+900000),updatedAt:new Date(time),
      ...(refund && {refundedAt:deliveredAt,refundReference:'REF-'+id}) })
  }
  return { orders, items, payments, snapshots, coupons }
}

async function seed() {
  const {ADMIN_EMAIL: email, ADMIN_PASSWORD: password} = process.env
  if (!email?.endsWith('@example.test') || !password || password.length<12 || Buffer.byteLength(password)>72) {
    throw Error('Cần ADMIN_EMAIL thuộc example.test và ADMIN_PASSWORD riêng trong .env.demo.')
  }
  execFileSync(process.execPath,[fileURLToPath(import.meta.resolve('prisma/build/index.js')),'migrate','deploy'],{stdio:'inherit'})
  const [{db,schema}] = await prisma.$queryRaw`SELECT current_database() AS db, current_schema() AS schema`
  if (db !== 'smashzone_demo' || schema !== db) throw Error('Sai database demo.')
  const existing = await prisma.order.count({where:{orderCode:{startsWith:'DEMO-SZ-'}}})
  if (existing === count) return console.log('Đã có 1.000 đơn demo, giữ nguyên dữ liệu.')
  // Migrations prepopulate the category table even on a fresh database.
  if (await prisma.user.count() || await prisma.order.count() || await prisma.product.count() || await prisma.brand.count() || await prisma.coupon.count()) {
    throw Error('Chỉ khởi tạo trên database demo trống.')
  }
  await seedCatalog()
  await fillCatalog({apply:true,seed:true})
  const adminHash = await bcrypt.hash(password,12)
  const users = customers(await bcrypt.hash(randomBytes(32).toString('hex'),12))
  await prisma.$transaction(async tx => {
    const products = await tx.product.findMany({where:{isActive:true},include:{brand:true,category:true,images:true},orderBy:{slug:'asc'}})
    const variants = inventory(products)
    const data = generate(products,users)
    await tx.user.create({data:{id:'demo-admin',role:'ADMIN',email,name:'SmashZone Demo',passwordHash:adminHash}})
    await tx.user.createMany({data:users})
    await tx.coupon.create({data:{code:'DEMO50',amount:50000,used:data.coupons,maxUses:500,expiresAt:new Date(today+365*day)}})
    for (const p of products) await tx.product.update({where:{id:p.id},data:{stock:p.stock,soldCount:p.soldCount}})
    await tx.productVariant.createMany({data:variants})
    await tx.order.createMany({data:data.orders})
    await tx.orderItem.createMany({data:data.items})
    await tx.orderItemInventory.createMany({data:data.snapshots})
    await tx.payment.createMany({data:data.payments})
    console.log({ products:products.length, variants:variants.length, customers:users.length, orders:data.orders.length,
      stock:products.reduce((n,p)=>n+p.stock,0), sold:products.reduce((n,p)=>n+p.soldCount,0) })
  },{isolationLevel:'Serializable',timeout:120000})
}

try { await seed() }
catch (error) { console.error(error.code || (error.name === 'Error' && !error.stack?.includes('child_process') ? error.message : error.name)); process.exitCode=1 }
finally { await prisma.$disconnect() }
