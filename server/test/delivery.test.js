import { test } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcrypt'
import {randomUUID} from 'node:crypto'
import {prisma as db,password,request,expectStatus} from './fixture.js'

test('dispatch, role isolation, COD replay, reconciliation, returns, failed delivery and prepaid orders',async()=>{
  const hash=await bcrypt.hash(password,4)
  async function user(name,role){
    const email=name.toLowerCase()+'@example.test'
    const {id}=await db.user.create({data:{email,name,passwordHash:hash,role,...(role==='SHIPPER'&&{driver:{create:{code:name,plate:name,vehicle:'Xe'}}})}})
    const {cookie}=await request('/auth/login',{method:'POST',body:{email,password}})
    return {id,cookie}
  }
  const a=await user('Admin','ADMIN'), b=await user('Admin2','ADMIN'), d=await user('Driver','SHIPPER'), e=await user('Other','SHIPPER'), customer=await user('Buyer','USER')
  const call=async(u,path,body,status=200)=>expectStatus(await request('/delivery'+path,{cookie:u.cookie,method:body?'POST':'GET',body:body??undefined}),status)
  await call(customer,'',null,403)
  await call(d,'/settle',{},403)
  expectStatus(await request('/admin/dashboard',{cookie:d.cookie}),403)
  const category=await db.category.create({data:{slug:'test',name:'Test'}})
  const brand=await db.brand.create({data:{slug:'test',name:'Test'}})
  const product=async(slug,extra={})=>db.product.create({data:{slug,name:slug,description:slug,price:100000,stock:10,brandId:brand.id,categoryId:category.id,...extra}})
  const p=await product('product')
  const v=await db.productVariant.create({data:{sku:'SKU',stock:2,productId:p.id,options:{size:1}}})
  const bundle=await product('bundle',{isBundle:true,bundleParts:{create:{productId:p.id,variantId:v.id,quantity:2}}})
  const buy=async(productId,method='COD')=>{
    expectStatus(await request('/cart/items',{method:'POST',cookie:customer.cookie,body:{productId,quantity:1,...(productId===p.id&&{variantId:v.id})}}),201)
    const o=expectStatus(await request('/orders',{method:'POST',cookie:customer.cookie,body:{idempotencyKey:randomUUID(),recipientName:'Tester',province:'Hanoi',phone:'0900000000',shippingAddress:'Street'}}),201)
    if(method!=='COD') await db.order.update({where:{id:o.id},data:{paymentMethod:method,paymentStatus:'PAID'}})
    for(const action of ['CONFIRMED','PACKING','READY']){
      const version=(await db.order.findUnique({where:{id:o.id}})).updatedAt
      expectStatus(await request('/admin/orders/'+o.id+'/review',{method:'POST',cookie:a.cookie,body:{version,action,...(action==='CONFIRMED'&&{checked:true,method:'PHONE'})}}),200)
    }
    const body={driverId:d.id,ids:[o.id]}
    await call(a,'/assign',body)
    if(productId===p.id) await call(a,'/assign',body,409)
    const shipment=await db.shipment.findUnique({where:{orderId:o.id}})
    const path='/shipments/'+shipment.id
    const step=(action,values={},actor=d,status=200)=>call(actor,path,{action,...values},status)
    if(productId===p.id){
      await step('ACCEPTED',{},e,404)
      await step('DELIVERED',{},d,409)
    }
    for(const action of ['ACCEPTED','PICKED_UP','IN_TRANSIT']) await step(action)
    return {o,step,id:shipment.id}
  }
  for(const productId of [p.id,bundle.id]){
    const {step}=await buy(productId)
    await step('FAILED',{reason:'Từ chối nhận'})
    await step('RESCHEDULED',{eta:new Date(Date.now()+60000).toISOString()})
    await step('IN_TRANSIT')
    await step('FAILED',{reason:'Từ chối nhận'})
    await step('RETURNING')
    await step('HANDOVER')
    const stock=async()=> (await db.productVariant.findUnique({where:{id:v.id}})).stock
    assert.equal(await stock(),productId===p.id?1:0)
    await step('RETURNED',{condition:'GOOD'},a)
    await step('RETURNED',{condition:'GOOD'},a,409)
    assert.equal(await stock(),2)
  }
  const basic=await product('simple')
  const {o,step,id}=await buy(basic.id)
  const pay={amount:o.totalAmount,checked:true,method:'CASH'}
  await step('DELIVERED',pay)
  await step('DELIVERED',pay)
  const where={id:o.id}
  const stamp=async()=> (await db.order.findUnique({where})).salesRecognizedAt.toISOString()
  const before=await stamp()
  const bill={ids:[id],received:o.totalAmount,method:'CASH',id:randomUUID()}
  const attempts=await Promise.all([a,b].map(actor=>request('/delivery/settle',{cookie:actor.cookie,method:'POST',body:{...bill,id:randomUUID()}})))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
  assert.equal(before,await stamp())
  await db.order.update({where,data:{createdAt:new Date('2001-01-10T00:00:00Z')}})
  const report=async range=>expectStatus(await request('/admin/dashboard'+range,{cookie:a.cookie}),200).shippingFinance
  const first=await report('?from=2001-01-01&to=2001-01-31')
  assert.equal(first.placed,o.totalAmount)
  assert.equal(Number(first.settled),0)
  assert.equal((await report('')).settled,o.totalAmount)
  expectStatus(await request('/admin/dashboard',{cookie:customer.cookie}),403)
  assert.equal(await db.collection.count(),1)
  assert.equal((await db.order.findUnique({where})).receivedAt,null)
  const missing='/orders/'+o.id+'/missing'
  await call(customer,missing,{})
  await call(customer,missing,{})
  assert.equal(await db.orderEvent.count({where:{orderId:o.id,action:'NOT_RECEIVED'}}),1)
  assert.equal(await db.notice.count({where:{userId:a.id,path:'/admin/orders/'+o.id,message:{contains:'chưa nhận'}}}),1)
  assert.equal(before,await stamp())
  const item={itemId:o.items[0].id,quantity:1,kind:'REFUND',reason:'Lỗi'}
  const url='/orders/'+o.id+'/returns'
  await call(customer,url,item)
  await call(customer,url,item,409)
  const ret=(await call(a,'/returns'))[0]
  for(const stage of ['APPROVED','WAITING','RECEIVED','INSPECTING','REFUNDING','COMPLETED'])
    await call(a,'/returns/'+ret.id,{stage,condition:'GOOD',reference:'REF1',amount:'50000'})
  assert.equal(await db.productRefund.count(),1)
  for(const m of ['VIETQR','VNPAY']){
    const online=await buy(basic.id,m)
    await online.step('DELIVERED',pay,d,409)
    await online.step('DELIVERED',{checked:true})
  }
  assert.equal(await db.collection.count(),1)
  const diff=await buy(basic.id)
  await diff.step('DELIVERED',{...pay,amount:'100'})
  assert.equal((await db.order.findUnique({where:{id:diff.o.id}})).salesRecognizedAt,null)
  await diff.step('RESOLVE',{amount:o.totalAmount,note:'Đã thu bổ sung'},a)
  assert.equal((await call(a,'/settle',{...bill,ids:[diff.id],received:'1'})).status,'DISPUTED')
  assert.ok((await call(customer,'/notices')).length)
  expectStatus(await request('/admin/users/'+d.id+'/status',{cookie:a.cookie,method:'PATCH',body:{isActive:false}}),200)
  await call(d,'',null,401)
})
