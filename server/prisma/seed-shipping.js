import bcrypt from 'bcrypt'
import {randomUUID} from 'node:crypto'

const {TEST_DATABASE_URL:url,SHIPPING_DEMO_PASSWORD:password,NODE_ENV}=process.env
if(NODE_ENV!=='test'||!/^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/postgres\?schema=shipping_demo\d*$/.test(url)||password?.length<12||!password)
  throw Error('Cần schema shipping_demo riêng trên localhost, NODE_ENV=test và mật khẩu từ 12 ký tự.')
process.env.DATABASE_URL=url
const {prisma:db}=await import('../src/config/prisma.js')
const {checkoutCart}=await import('../src/services/orders.js')
const {processReview}=await import('../src/services/review.js')
const {assign,move,settle,requestReturn}=await import('../src/services/delivery.js')
try{
 if(await db.user.count()||await db.product.count()||await db.order.count()) throw Error('Cần schema demo trống.')
 const passwordHash=await bcrypt.hash(password,10)
 const account=(name,role)=>db.user.create({data:{name,email:name+'@example.test',passwordHash,role,
 ...(role==='SHIPPER'?{driver:{create:{code:name,plate:'DEMO-'+name,vehicle:'Xe máy'}}}:role==='USER'?{cart:{create:{}}}:{})}})
 const admin=await account('admin','ADMIN')
 const drivers=[],buyers=[]
 for(let i=1;i<=3;i++){
   drivers.push(await account('ship'+i,'SHIPPER'))
   buyers.push(await account('buyer'+i,'USER'))
 }
 const {id:brandId}=await db.brand.create({data:{slug:'demo',name:'Demo'}})
 const {id:categoryId}=await db.category.create({data:{slug:'demo',name:'Cầu lông'}})
 const product=(slug,name,extra={})=>db.product.create({data:{slug,name,description:name,brandId,categoryId,stock:100,price:150000,...extra}})
 const p=await product('vot','Vợt tập')
 const v=await db.productVariant.create({data:{productId:p.id,sku:'VOT-4U',stock:100,options:{size:'4U'}}})
 const bundle=await product('cap','Cặp vợt',{isBundle:true,price:280000,bundleParts:{create:{productId:p.id,variantId:v.id,quantity:2}}})
 const simple=await product('cau','Ống cầu')
 const cases=['READY','ASSIGNED','IN_TRANSIT','FAILED','RESCHEDULED','HANDOVER','PENDING','PACKING','COLLECT','SETTLE','ONLINE','RETURN']
 for(const [i,target] of cases.entries()){
   const userId=buyers[i%3].id,d=drivers[i%3]
   const cart=await db.cart.findUnique({where:{userId}})
   await db.cartItem.create({data:{cartId:cart.id,quantity:1,...(i%3===0?{productId:p.id,variantId:v.id}:{productId:i%3===1?bundle.id:simple.id})}})
   const o=await checkoutCart(userId,{stringing:[],idempotencyKey:randomUUID(),paymentMethod:'COD',recipientName:'Khách thử '+i,phone:'0900000000',shippingAddress:'Đường thử nghiệm',province:'Hà Nội'},'127.0.0.1')
   const where={id:o.id}
   if(target==='PENDING') continue
   const online=target==='ONLINE'
   if(online) await db.order.update({where,data:{paymentMethod:'VNPAY',paymentStatus:'PAID',payments:{create:{transactionRef:'DEMO-'+o.id,amount:o.totalAmount,status:'PAID',paidAt:new Date(),applied:true,requestIp:'127.0.0.1',expiresAt:new Date(Date.now()+900000)}}}})
   for(const action of ['CONFIRMED','PACKING','READY']){
     const version=(await db.order.findUnique({where})).updatedAt.toISOString()
     await processReview(o.id,admin.id,{action,version,...(action==='CONFIRMED'&&{checked:true,method:'PHONE'})})
     if(action===target) break
   }
   if(['READY','PACKING'].includes(target))continue
   await assign(admin.id,{ids:[o.id],driverId:d.id,maxAttempts:3})
   if(target==='ASSIGNED')continue
   const {id}=await db.shipment.findUnique({where:{orderId:o.id}})
   const step=(action,values={})=>move(d,id,{action,note:'',...values})
   for(const action of ['ACCEPTED','PICKED_UP','IN_TRANSIT'])await step(action)
   if(target==='IN_TRANSIT')continue
   if(['FAILED','RESCHEDULED','HANDOVER'].includes(target)){
     await step('FAILED',{reason:'Không liên lạc được'})
     if(target==='RESCHEDULED')await step(target,{eta:new Date(Date.now()+86400000).toISOString()})
     if(target==='HANDOVER'){await step('RETURNING');await step(target)}
     continue
   }
   await step('DELIVERED',{checked:true,...(!online&&{method:'CASH',amount:String(o.totalAmount)})})
   if(target==='SETTLE')await settle(admin.id,{id:randomUUID(),ids:[id],received:String(o.totalAmount),method:'CASH',note:'Demo'})
   if(target==='RETURN')await db.$transaction(tx=>requestReturn(tx,userId,o.id,{itemId:o.items[0].id,quantity:1,kind:'REFUND',reason:'Lỗi sản phẩm'}))
 }
 console.log('Đã tạo',await db.order.count(),'đơn thử nghiệm.')
}finally{await db.$disconnect()}
