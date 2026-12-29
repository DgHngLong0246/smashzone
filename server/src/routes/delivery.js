import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcrypt'
import { prisma as db } from '../config/prisma.js'
import { authenticate, adminOnly } from '../middleware/auth.js'
import { registration, phone } from '../validators/auth.js'
import { ok, HttpError, identifier as key } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { assign,move,settle,reportMissing,requestReturn,processReturn } from '../services/delivery.js'

const router=Router()
export default router
router.use(authenticate)
const ids=z.array(key).min(1).max(100).refine(v=>new Set(v).size===v.length)
const text=z.string().trim().max(500)
const note=text.default('')
const cash=z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
const method=z.enum(['CASH','BANK'])
const condition=z.enum(['GOOD','DAMAGED'])
const image=z.url({protocol:/^https$/}).max(900).optional()
const staff=(req,res,next)=>{
  if(!['ADMIN','SHIPPER'].includes(req.user.role)) throw new HttpError(403,'Không có quyền vận chuyển.')
  next()
}
const write=fn=>async(req,res)=>ok(res,(await fn(req))??null)
router.get('/notices',async(req,res)=>ok(res,await db.notice.findMany({where:{userId:req.user.id},orderBy:{createdAt:'desc'}})))
router.patch('/notices',write(req=>db.notice.updateMany({where:{userId:req.user.id,readAt:null,id:z.strictObject({id:key.optional()}).parse(req.body).id},data:{readAt:new Date()}})))
router.post('/orders/:id/missing',write(req=>serializable(tx=>reportMissing(tx,req.params.id,req.user.id))))
router.post('/orders/:id/returns',write(req=>serializable(tx=>requestReturn(tx,req.user.id,req.params.id,z.strictObject({
  itemId:key,quantity:z.number().int().positive().max(99),kind:z.enum(['EXCHANGE','REFUND']),reason:text.min(2),image
}).parse(req.body)))))
router.use(staff)
const orderFields={orderCode:true,recipientName:true,phone:true,shippingAddress:true,province:true,ward:true,note:true,totalAmount:true,paymentMethod:true,paymentStatus:true,
  items:{select:{productName:true,variantLabel:true,quantity:true,stringing:true}}}
router.get('/',async(req,res)=>{
  const admin=req.user.role==='ADMIN'
  const driverId=admin?undefined:req.user.id
  const [shipments,drivers,ready,bills]=await Promise.all([
    db.shipment.findMany({where:{driverId},orderBy:{assignedAt:'desc'},include:{collection:true,order:{select:orderFields}}}),
    db.driver.findMany({where:{id:driverId},include:{user:{select:{name:true,email:true,phone:true,isActive:true}}}}),
    admin?db.order.findMany({where:{status:'CONFIRMED',reviewStage:'READY',shipment:null},select:{id:true,...orderFields}}):[],
    db.settlement.findMany({where:{driverId},orderBy:{createdAt:'desc'},select:{id:true,driverId:true,expected:true,received:true,status:true,createdAt:true,method:true,...(admin&&{note:true,adminId:true,reference:true})}})
  ])
  ok(res,{shipments,drivers,ready,bills})
})
router.post('/shipments/:id',write(req=>move(req.user,req.params.id,z.strictObject({
  action:z.enum(['ACCEPTED','PICKED_UP','IN_TRANSIT','FAILED','RESCHEDULED','RETURNING','HANDOVER','RETURNED','DELIVERED','RESOLVE']),
  reason:text.optional(),note,eta:z.iso.datetime().optional(),amount:cash.optional(),method:method.optional(),
  checked:z.boolean().optional(),condition:condition.optional(),image
}).parse(req.body))))
router.use(adminOnly)
const profile={vehicle:text.min(1),plate:text.min(1),working:z.boolean()}
router.post('/drivers',write(async req=>{
  const {password,name,email,phone:number,code,...data}=registration.extend({...profile,phone,code:key}).parse(req.body)
  const passwordHash=await bcrypt.hash(password,12)
  await db.user.create({data:{email,name,phone:number,passwordHash,role:'SHIPPER',driver:{create:{code,...data}}}})
}))
router.patch('/drivers/:id',write(async req=>{
  const {name,phone:number,...data}=z.strictObject({...profile,name:text.min(2).max(100),phone}).parse(req.body)
  await db.driver.update({where:{id:req.params.id},data:{...data,user:{update:{name,phone:number}}}})
}))
router.post('/assign',write(req=>assign(req.user.id,z.strictObject({ids,driverId:key,maxAttempts:z.number().int().min(1).max(20).default(3)}).parse(req.body))))
router.post('/settle',write(req=>settle(req.user.id,z.strictObject({id:z.uuid(),ids,received:cash,method,reference:text.optional(),note}).parse(req.body))))
router.get('/returns',async(req,res)=>ok(res,await db.returnRequest.findMany({orderBy:{createdAt:'desc'},include:{
  order:{select:{orderCode:true}},item:{select:{productName:true,variantLabel:true,subtotal:true,quantity:true}}
}})))
router.post('/returns/:id',write(req=>serializable(tx=>processReturn(tx,req.user.id,req.params.id,z.strictObject({
  stage:z.enum(['APPROVED','REJECTED','WAITING','RECEIVED','INSPECTING','REFUNDING','COMPLETED']),
  note,amount:cash.optional(),reference:text.max(120).toUpperCase().optional(),condition:condition.optional()
}).parse(req.body)))))
router.get('/activity',async(req,res)=>ok(res,await db.orderEvent.findMany({take:200,orderBy:{createdAt:'desc'},include:{order:{select:{orderCode:true}}}})))
