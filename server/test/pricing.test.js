import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import bcrypt from 'bcrypt'
import { password, prisma, request, expectStatus } from './fixture.js'

test('SKU floors, allocation, stock tiers, privacy, last coupon, snapshots and returns', async () => {
  const email = 'promo@example.test'
  await prisma.user.create({ data: { name: 'Admin', email, passwordHash: await bcrypt.hash(password,4), role: 'ADMIN' } })
  const admin = (await request('/auth/login',{ method:'POST', body:{email,password} })).cookie
  const manage = (path,method='GET',body) => request('/admin/'+path,{cookie:admin,method,body})
  const report = async () => expectStatus(await manage('pricing'),200)
  expectStatus(await request('/admin/pricing'),401)
  const category = await prisma.category.create({ data:{ name:'Test',slug:'test' } })
  const brand = await prisma.brand.create({ data:{ name:'Test',slug:'test' } })
  const fields = { categoryId:category.id,brandId:brand.id,price:1000000,description:'Test' }
  const variants = [0,1,5,6,15,16,30,31,50,51,51,51,51,51].map((stock,i) =>
    ({ stock, sku:'QA'+i, options:{size:String(i)} }))
  const p = await prisma.product.create({data:{...fields,name:'Test',slug:'test',variants:{create:variants}},
    include:{variants:true}})
  const line = i => ({productId:p.id,variantId:p.variants.find(v => v.sku === 'QA'+i).id,quantity:1})
  const combo = await prisma.product.create({data:{...fields,name:'Combo',slug:'combo',isBundle:true,
    bundleParts:{ create:[{...line(5),quantity:2},line(6)] }}})
  const rules = variants.map((v,i) => ({key:JSON.stringify([p.id,line(i).variantId]),
    cost:[null,1000000,920000,999999][i-10] ?? (i===10 ? null : 200000),
    minimum:50000, extra:0, margin:0, enabled:true, stack:false, rates:[3,5,10,15,20]}))
  rules.push({...rules[1],key:JSON.stringify([combo.id,null]),cost:null})
  expectStatus(await manage('pricing','PUT',rules),200)
  const { rows } = await report()
  const hidden = await request('/offers?compact=1')
  assert.equal(hidden.data.deals.length,11)
  const unauth = await request('/auth/register',{ method:'POST',body:{name:'Buyer',email:'buyer@demo.test',password} })
  expectStatus(await request('/admin/pricing',{cookie:unauth.cookie}),403)
  assert.deepEqual(variants.map(v=>Number(rows.find(r=>r.sku===v.sku).discount)),
    [0,30000,30000,50000,50000,100000,100000,150000,150000,200000,0,0,30000,0])
  assert.equal(rows.find(r=>r.bundle).cost,'600000')
  const preview = async patch => expectStatus(await manage('pricing/preview','POST',[{...rules[9],...patch}]),200)[0]
  const policy = {fee:200,minStock:1,days:30,sold:0,age:0,restocked:null}
  const fee = await preview({cost:700000,extra:50000,margin:10,policy})
  assert.equal((await preview({policy:{...policy,tiers:[2,4,6,55]}})).discount,'150000')
  assert.equal(fee.discount,'147727')
  assert.equal(fee.profit,'85227')
  assert.equal((await preview({policy:{...policy,minStock:52}})).discount,'0')
  const quote = (guestItems,code) => request('/orders/guest/quote',{method:'POST',body:{guestItems,code}})
  const mixed = [line(5),line(12),line(10)]
  const check = async (code,amount) => {
    const q = expectStatus(await quote(mixed,code),200)
    assert.equal(q.discount,String(amount))
    return q
  }
  await check('SZ-KHO',130000)
  expectStatus(await quote([line(0)],'SZ-KHO'),409)
  const base = {percent:10, maxUses:1, expiresAt:new Date('2099-01-01')}
  for (const [code,change] of Object.entries({LAST:{},OLD:{expiresAt:new Date(0)},EMPTY:{used:1},
    LIMIT:{maxDiscount:50000},FIXED:{percent:null,amount:2000000},SKU:{scope:{skus:[rules[12].key]}},
    OTHER:{scope:{categories:['unrelated']}}})) await prisma.coupon.create({data:{...base,code,...change}})
  for (const code of ['OLD','EMPTY','OTHER']) expectStatus(await quote(mixed,code),409)
  await check('LIMIT',50000)
  await check('SKU',30000)
  await check('SZ-BEST',780000)
  const q = await check('LAST',130000)
  const offers = expectStatus(await request('/offers'),200)
  const privateFields = /"(cost|profit|pricing|margin|floor|fee|minimum|unitCost|extra|policy|capacity|rule|scope)":/
  assert.doesNotMatch(JSON.stringify([offers,q]),privateFields)
  const body = {guestItems:mixed,recipientName:'QA Guest',phone:'0900000000',province:'Ha Noi',ward:'Dong Da',
    shippingAddress:'Test street',couponCode:'LAST',expected:{total:Number(q.totalAmount),
      items:q.lines.map(l=>({id:l.id,quantity:1,unitPrice:1000000}))}}
  const buy = async () => {
    const {cookie} = await request('/orders/guest/session',{method:'POST'})
    return request('/orders/guest',{method:'POST',cookie,body:{...body,idempotencyKey:randomUUID()}})
  }
  const revise = cost => prisma.priceRule.update({where:{key:rules[5].key},data:{cost}})
  await revise(940000)
  expectStatus(await buy(),409)
  await revise(200000)
  const result = await Promise.all([buy(),buy()])
  assert.deepEqual(result.map(r=>r.status).sort(),[201,409])
  const order = result.find(r=>r.status===201).data
  assert.doesNotMatch(JSON.stringify(order),privateFields)
  const saved = await prisma.orderItem.findMany({where:{orderId:order.id},select:{pricing:true}})
  assert.deepEqual(saved.map(s=>Number(s.pricing.discount)).sort((a,b)=>a-b),[0,30000,100000])
  await revise(300000)
  assert.equal(saved.find(s=>s.pricing.discount==='100000').pricing.unitCost,'200000')
  assert.equal((await prisma.coupon.findUnique({where:{code:'LAST'}})).used,1)
  const plain = await prisma.product.create({data:{...fields,name:'Vợt chưa cấu hình',slug:'plain',stock:3,price:4890000}})
  const guestItems = [{productId:plain.id,quantity:1}]
  await prisma.coupon.create({data:{...base,code:'VOT5',percent:5,maxDiscount:100000,minOrder:500000,
    scope:{categories:[category.id],margin:5,minimum:1000}}})
  expectStatus(await quote(guestItems,'SZ-KHO'),409)
  expectStatus(await quote(guestItems,'OTHER'),409)
  const manual = expectStatus(await quote(guestItems,'VOT5'),200)
  assert.equal(manual.discount,'100000')
  assert.equal(expectStatus(await quote(guestItems,'FIXED'),200).discount,'2000000')
  assert.equal(expectStatus(await quote(guestItems,'SZ-BEST'),200).couponCode,'FIXED')
  assert.ok(expectStatus(await request('/offers'),200).coupons.some(c=>c.code==='VOT5'&&c.matches.some(m=>m.id===plain.id)))
  const {cookie}=await request('/orders/guest/session',{method:'POST'})
  const purchase=expectStatus(await request('/orders/guest',{method:'POST',cookie,body:{...body,
    idempotencyKey:randomUUID(),guestItems,couponCode:'VOT5',expected:{total:Number(manual.totalAmount),
      items:[{id:manual.lines[0].id,quantity:1,unitPrice:4890000}]}}}),201)
  assert.equal(purchase.discount,manual.discount)
  assert.equal(purchase.totalAmount,manual.totalAmount)
  expectStatus(await quote(guestItems,'VOT5'),409)
})
