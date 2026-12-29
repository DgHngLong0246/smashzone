import { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { changeOrder, inventoryFor, refundIn } from './orders.js'

const D = Prisma.Decimal
export function ensure(condition,message='Bước xử lý không hợp lệ hoặc dữ liệu đã thay đổi.') {
  if (!condition) throw new HttpError(409,message)
}
const tracking = () => 'SZV-' + randomUUID().replaceAll('-','').toUpperCase()
export async function log(tx,orderId,actor,action,message,internal={}) {
  await tx.orderEvent.create({data:{orderId,actor,action,message,internal}})
}
export async function notify(tx,userId,message,path) {
  if(userId) await tx.notice.create({data:{userId,message,path}})
}
export async function assign(actor,{ids,driverId,maxAttempts}) {
  return serializable(async tx=>{
    await tx.driver.findFirstOrThrow({where:{id:driverId,working:true,user:{isActive:true,role:'SHIPPER'}}})
    for(const orderId of ids.toSorted()){
      const o=await tx.order.findUniqueOrThrow({where:{id:orderId},include:{shipment:true}})
      const old=o.shipment
      ensure(o.reviewStage==='READY' && o.status==='CONFIRMED' && (o.paymentMethod==='COD'?o.paymentStatus==='PENDING':o.paymentStatus==='PAID'))
      ensure(!old || (['ASSIGNED','ACCEPTED'].includes(old.status) && old.driverId!==driverId),'Đơn đã giao cho người này hoặc đã lấy hàng.')
      const data={driverId,maxAttempts,status:'ASSIGNED',assignedAt:new Date(),eta:o.deliveryEstimate}
      const s=await tx.shipment.upsert({where:{orderId},create:{...data,tracking:tracking(),orderId},update:data})
      await log(tx,orderId,actor,'ASSIGNED','Đã phân công giao hàng',{driverId,previous:old?.driverId??null})
      await notify(tx,driverId,'Nhận phân công '+s.tracking,'/shipper/orders/'+s.id)
      if(old) await notify(tx,old.driverId,'Đã chuyển '+s.tracking+' cho người khác','/shipper')
    }
  },['P2002'])
}
const labels={ACCEPTED:'Shipper đã nhận đơn',PICKED_UP:'Đã lấy hàng từ kho',IN_TRANSIT:'Đang giao hàng',FAILED:'Giao hàng chưa thành công',RESCHEDULED:'Đã hẹn giao lại',RETURNING:'Đang hoàn về kho',HANDOVER:'Shipper đã bàn giao hàng hoàn',RETURNED:'Kho đã nhận hàng hoàn',DELIVERED:'Giao thành công'}
const transitions={ASSIGNED:['ACCEPTED'],ACCEPTED:['PICKED_UP'],PICKED_UP:['IN_TRANSIT'],IN_TRANSIT:['FAILED','DELIVERED'],FAILED:['RESCHEDULED','RETURNING'],RESCHEDULED:['IN_TRANSIT'],RETURNING:['HANDOVER'],HANDOVER:['RETURNED']}
export function move(user,id,input){
  return serializable(async tx=>{
    const admin=user.role==='ADMIN'
    const s=await tx.shipment.findFirstOrThrow({where:{id,...(!admin&&{driverId:user.id})},include:{order:true,collection:true}})
    const {order:o,status:before}=s
    const {action,reason,note,eta,amount,method}=input
    const cod=o.paymentMethod==='COD'
    const now=new Date()
    if(action==='RESOLVE'){
      ensure(admin && s.collection?.status==='DISPUTED' && !s.collection.settlementId && note && amount && new D(amount).eq(o.totalAmount))
      await tx.collection.update({where:{shipmentId:id},data:{status:'PENDING',amount,collectedAt:now}})
      await tx.order.update({where:{id:o.id},data:{paymentStatus:'PAID'}})
      await log(tx,o.id,user.id,action,'Đã xác minh thu đủ COD',{note,original:s.collection.amount.toString(),amount})
      return
    }
    if(!admin && action==='DELIVERED' && before===action){
      ensure(!cod || (amount && s.collection.amount.eq(amount) && s.collection.method===method))
      return
    }
    ensure(transitions[before]?.includes(action))
    ensure(admin ? ['RETURNING','RESCHEDULED','RETURNED'].includes(action) :
      action!=='RETURNED' && !(before==='FAILED' && s.attempts>=s.maxAttempts),'Cần quản trị viên quyết định.')
    const data={status:action}
    if(action==='RESCHEDULED'){
      ensure(eta && new Date(eta)>now,'Hãy chọn giờ giao lại trong tương lai.')
      data.eta=eta
    }
    if(action==='FAILED') ensure(reason,'Cần lý do thất bại.')
    if(action==='IN_TRANSIT'){
      data.attempts={increment:1}
      if(o.status==='CONFIRMED') await changeOrder(tx,o.id,'SHIPPING',null,user.id,undefined,true)
      else ensure(o.status==='SHIPPING')
    }
    if(action==='RETURNED'){
      ensure(input.condition)
      await changeOrder(tx,o.id,'CANCELLED',null,user.id,{damaged:input.condition==='DAMAGED'},true)
    }
    if(action==='DELIVERED'){
      ensure(input.checked && o.status==='SHIPPING')
      if(cod){
        ensure(amount && method && o.paymentStatus==='PENDING')
        const exact=o.totalAmount.eq(amount)
        await tx.collection.create({data:{shipmentId:id,expected:o.totalAmount,amount,method,status:exact?'PENDING':'DISPUTED'}})
        if(exact) await tx.order.update({where:{id:o.id},data:{paymentStatus:'PAID'}})
      } else ensure(o.paymentStatus==='PAID' && !amount && !method)
      await changeOrder(tx,o.id,'DELIVERED',null,user.id,{before,note,amount:amount??null},true)
      data.deliveredAt=now
    }
    await tx.shipment.update({where:{id},data})
    if(!['DELIVERED','IN_TRANSIT'].includes(action)||before==='RESCHEDULED')
      await log(tx,o.id,user.id,action,labels[action],{...input,before,attempt:s.attempts})
    if(action==='DELIVERED' && cod && !o.totalAmount.eq(amount)) return {status:'DISPUTED'}
    if(admin) await notify(tx,s.driverId,s.tracking+' · '+labels[action],'/shipper/orders/'+id)
  },['P2002'])
}
export function settle(actor,input){
  const {id,ids,received,method,reference,note}=input
  return serializable(async tx=>{
    const prior=await tx.settlement.findUnique({where:{id},include:{collections:true}})
    if(prior){
      ensure(prior.adminId===actor && prior.received.eq(received) && prior.method===method && prior.reference===(reference||null) &&
        prior.collections.length===ids.length && prior.collections.every(c=>ids.includes(c.shipmentId)))
      return prior
    }
    const rows=await tx.collection.findMany({where:{shipmentId:{in:ids},status:'PENDING',settlementId:null},include:{shipment:true}})
    ensure(rows.length===ids.length && new Set(rows.map(c=>c.shipment.driverId)).size===1,'Chọn các khoản đang chờ của cùng một shipper.')
    const expected=rows.reduce((n,c)=>n.add(c.amount),new D(0))
    const driverId=rows[0].shipment.driverId
    const status=expected.eq(received)?'SETTLED':'DISPUTED'
    ensure(method!=='BANK'||reference,'Cần mã giao dịch chuyển khoản.')
    const bill=await tx.settlement.create({data:{id,driverId,adminId:actor,received,expected,status,method,reference:reference||null,note}})
    const result=await tx.collection.updateMany({where:{shipmentId:{in:ids},settlementId:null,status:'PENDING'},data:{status,settlementId:id}})
    ensure(result.count===ids.length)
    for(const row of rows) await log(tx,row.shipment.orderId,actor,'SETTLEMENT','Đối soát nội bộ',{id,status})
    if(status==='DISPUTED'){
      const admins=await tx.user.findMany({where:{role:'ADMIN',isActive:true},select:{id:true}})
      for(const a of admins)await notify(tx,a.id,'Phiếu COD chênh lệch '+id,'/admin/settlements')
    }
    await notify(tx,driverId,status==='SETTLED'?'Đã đối soát COD':'Có chênh lệch bàn giao COD','/shipper/settlements')
    return bill
  },['P2002'])
}
export async function reportMissing(tx,orderId,userId){
  const order = await tx.order.findFirstOrThrow({
    where: { id: orderId, userId, status: 'DELIVERED' },
    select: { orderCode: true, receivedAt: true }
  })
  ensure(!order.receivedAt)
  if (await tx.orderEvent.findFirst({where:{orderId,action:'NOT_RECEIVED'}})) return
  await log(tx,orderId,userId,'NOT_RECEIVED','Khách báo chưa nhận được hàng')
  const admins = await tx.user.findMany({where:{role:'ADMIN',isActive:true},select:{id:true}})
  for (const admin of admins) {
    await notify(tx,admin.id,order.orderCode+' · Khách báo chưa nhận được hàng','/admin/orders/'+orderId)
  }
}
export async function requestReturn(tx,userId,orderId,input){
  const item=await tx.orderItem.findFirstOrThrow({where:{id:input.itemId,orderId,order:{userId,status:'DELIVERED',paymentStatus:'PAID'}},include:{order:true}})
  ensure(item.order.deliveredAt && Date.now()-item.order.deliveredAt.getTime()<=Number(process.env.RETURN_DAYS||7)*86400000,'Quá thời hạn đổi trả.')
  const prev=await tx.returnRequest.aggregate({where:{itemId:item.id,stage:{not:'REJECTED'}},_sum:{quantity:true}})
  ensure(input.quantity+(prev._sum.quantity||0)<=item.quantity,'Vượt số lượng đã mua.')
  await tx.returnRequest.create({data:{orderId,...input}})
  await log(tx,orderId,userId,'RETURN_REQUEST','Đã gửi yêu cầu đổi trả')
}
const next={REQUESTED:['APPROVED','REJECTED'],APPROVED:['WAITING'],WAITING:['RECEIVED'],RECEIVED:['INSPECTING'],INSPECTING:['REFUNDING','COMPLETED','REJECTED'],REFUNDING:['COMPLETED']}
export async function processReturn(tx,actor,id,input){
  const {stage,note,amount,reference,condition}=input
  const r=await tx.returnRequest.findUniqueOrThrow({where:{id},include:{item:{include:{inventory:true},omit:{pricing:false}},order:true}})
  ensure(next[r.stage]?.includes(stage))
  const {item,order,quantity}=r
  const data={stage,resolution:note}
  if(stage==='REJECTED') ensure(note)
  if(stage==='REFUNDING') ensure(r.kind==='REFUND')
  if(stage==='COMPLETED'){
    ensure(condition && reference && order.paymentStatus==='PAID')
    const parts=item.inventory.length ? item.inventory.map(i=>({...i,quantity:i.quantity*quantity/item.quantity})) : [{...item,quantity}]
    for(const part of inventoryFor(parts)){
      ensure(Number.isInteger(part.quantity))
      const table=part.variantId?tx.productVariant:tx.product
      const where={id:part.variantId||part.productId}
      if(condition==='GOOD') await table.update({where,data:{stock:{increment:part.quantity}}})
      if(r.kind==='EXCHANGE') ensure((await table.updateMany({where:{...where,stock:{gte:part.quantity}},data:{stock:{decrement:part.quantity}}})).count)
    }
    if(r.kind==='REFUND'){
      ensure(r.stage==='REFUNDING' && amount && new D(amount).gt(0))
      const net=item.pricing?.net ?? item.subtotal.mul(order.subtotal.sub(order.discount)).div(order.subtotal)
      ensure(new D(amount).lte(new D(net).mul(quantity).div(item.quantity).toDecimalPlaces(2,D.ROUND_DOWN)),'Vượt tiền sản phẩm sau giảm.')
      ensure(!await tx.productRefund.findUnique({where:{orderId_reference:{orderId:order.id,reference}}}),'Mã hoàn tiền đã dùng.')
      const recoveredCost=condition==='GOOD'?new D(item.pricing?.unitCost||0).mul(quantity):0
      await refundIn(tx,order.id,{amount,reference,recoveredCost},actor)
      data.refund=amount
    }
  }
  await tx.returnRequest.update({where:{id},data})
  await log(tx,order.id,actor,'RETURN_UPDATE','Đã cập nhật yêu cầu đổi trả',{id,...input})
}
