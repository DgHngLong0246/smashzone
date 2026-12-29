// Standalone loopback demo. The production server never imports this file.
import express from 'express'
import { randomBytes, randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const url = process.env.TEST_DATABASE_URL
if (process.env.NODE_ENV !== 'test' ||
    !/^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/postgres\?schema=shipping_demo\d*$/.test(url)) {
  throw Error('Chỉ dùng database shipping_demo trên máy thử nghiệm.')
}
const origin = 'http://127.0.0.1:4180'
const gateway = 'https://payment.invalid'
const key = () => randomBytes(32).toString('hex')
Object.assign(process.env, {
  DATABASE_URL: url, DIRECT_DATABASE_URL: url, JWT_SECRET: key(), CLIENT_URL: origin,
  VNPAY_TMN_CODE: 'DEMO0001', VNPAY_HASH_SECRET: key(), VNPAY_CHECKOUT_ENABLED: 'true',
  VNPAY_PAYMENT_URL: gateway + '/pay', VNPAY_API_URL: gateway + '/query',
  VNPAY_RETURN_URL: gateway + '/return', VNPAY_RESULT_URL: gateway + '/payment-result',
})
const { default: api } = await import('./src/app.js')
const { prisma } = await import('./src/config/prisma.js')
const { paymentData, sign, validCallback, requireVnpay, vnpayAmount } = await import('./src/services/vnpay.js')
const config = requireVnpay()
const app = express()
const dist = fileURLToPath(new URL('../client/dist/', import.meta.url))
app.use((req, res, next) => {
  if (req.headers.host !== '127.0.0.1:4180') return res.sendStatus(403)
  res.set({'Referrer-Policy':'same-origin','Cache-Control':'no-store'})
  next()
})
app.use('/api', (req, res, next) => {
  // Map the test gateway URLs to loopback without changing the actual payment service.
  const json = res.json.bind(res)
  res.json = body => {
    if (body?.data?.paymentUrl?.startsWith(config.payment + '?')) {
      body.data.paymentUrl = body.data.paymentUrl.replace(gateway, origin)
    }
    if (req.originalUrl.startsWith('/api/payments/methods') && body.data) body.data.vnpaySandbox = true
    return json(body)
  }
  const redirect = res.redirect.bind(res)
  res.redirect = (status, location) => typeof location === 'string' && location.startsWith(config.result)
    ? redirect(status, location.replace(gateway, origin)) : redirect(status, location)
  req.url = '/api' + req.url
  api(req,res,next)
})

function page(content, mobile = false) {
  return `<!doctype html><html lang="vi"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>SmashZone · Thanh toán thử</title>
  <style>
  *{box-sizing:border-box}body{margin:0;display:grid;place-items:center;background:#eff2fc;min-height:100svh;padding:16px;font:16px/1.55 system-ui;color:#19213d}
  main{width:min(100%,450px);background:white;padding:clamp(20px,6vw,36px);border-radius:24px;box-shadow:0 18px 70px #293d821a;overflow-wrap:anywhere}
  b,a{color:#5633c7}h1{font-size:23px}strong{font-size:30px;display:block}p{color:#50607a}
  button{width:100%;font:inherit;font-weight:bold;border:0;border-radius:12px;background:linear-gradient(100deg,#6436da,#3455d5);color:white;padding:14px;cursor:pointer;margin:12px 0}button:disabled{opacity:.5}
  </style><main><b>⚡ SmashZone · MÔ PHỎNG</b><h1>Thanh toán VNPAY</h1>
  <p>Không trừ tiền thật. Không cần thẻ hay OTP.</p>${content}${mobile ? '' : '<a href="/products">Về cửa hàng thử nghiệm</a>'}</main></html>`
}
const qr = process.env.DEMO_QR_IP
  ? (await import('./demo-qr/phone.mjs')).startPhone(app, origin, page, process.env.DEMO_QR_IP)
  : null
app.get('/try', async (req,res) => {
  const product = await prisma.product.findUniqueOrThrow({where:{slug:'cau'}})
  res.send(page(`<p>Đơn thử cho khách vãng lai · 1 ống cầu</p>
  <button id="start">Tạo đơn thử và xem số tiền</button><p id="message" role="alert"></p>
  <script>
  const btn=document.querySelector('#start'), idempotencyKey=crypto.randomUUID()
  async function post(path,body={}) {
    const r=await fetch('/api/orders/guest'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Smashzone-Request':'1'},body:JSON.stringify(body)})
    const json=await r.json()
    if(!r.ok) throw Error(json.message)
    return json.data
  }
  btn.onclick=async()=>{
    btn.disabled=true
    try{
      await post('/session')
      const guestItems=[{productId:${JSON.stringify(product.id)},quantity:1}]
      const q=await post('/quote',{guestItems})
      const line=q.lines[0]
      const expected={total:Number(q.totalAmount),items:[{id:line.id,quantity:1,unitPrice:Number(line.product.price)}]}
      const o=await post('',{guestItems,expected,idempotencyKey,paymentMethod:'VNPAY',recipientName:'Khách thử',phone:'0900000000',shippingAddress:'Địa chỉ thử nghiệm',ward:'Phường thử',province:'Hà Nội'})
      location.assign((await post('/'+o.id+'/pay')).paymentUrl)
    }catch(e){document.querySelector('#message').textContent=e.message;btn.disabled=false}
  }
  </script>`))
})
app.all('/pay',async (req,res)=>{
  const q=req.query
  if (!validCallback(q,config) || q.vnp_Command!=='pay' || q.vnp_ReturnUrl!==config.callback) return res.sendStatus(400)
  const payment=await prisma.payment.findUnique({where:{transactionRef:q.vnp_TxnRef},include:{order:true}})
  if (!payment || q.vnp_Amount!==vnpayAmount(payment.amount) || !payment.amount.eq(payment.order.totalAmount) ||
      payment.status!=='PENDING'||payment.expiresAt<=new Date()||payment.reviewReason||
      !['PENDING','CONFIRMED'].includes(payment.order.status)) {
    return res.status(409).send(page('<p>Giao dịch đã xử lý hoặc hết hạn.</p><a href="/try">Tạo đơn khác</a><br>'))
  }
  if (req.method==='GET') {
    const summary = `<strong>${Number(payment.amount).toLocaleString('vi-VN')} ₫</strong>
      <small>Mã đơn · ${payment.order.orderCode.replace(/[^A-Za-z0-9-]/g,'')}</small>`
    return res.send(page(summary + (qr ? qr(req.originalUrl, summary, payment.expiresAt)
      : '<form method="post"><button>Thanh toán thử</button></form>')))
  }
  if (req.method!=='POST'||req.headers.origin!==origin) return res.sendStatus(403)
  const fields={vnp_TmnCode:config.merchant,vnp_TxnRef:q.vnp_TxnRef,vnp_Amount:q.vnp_Amount,
    vnp_ResponseCode:'00',vnp_TransactionStatus:'00',vnp_TransactionNo:String(randomInt(100000000000,999999999999))}
  const data=paymentData(fields)
  const query=data+'&vnp_SecureHash='+sign(data,config.secret)
  const base=origin+'/api/payments/vnpay/'
  const ipn=await fetch(base+'ipn?'+query,{signal:AbortSignal.timeout(10000)})
  if((await ipn.json()).RspCode!=='00') return res.status(409).send(page('<p>Không thể xác nhận giao dịch. Hãy kiểm tra lại đơn.</p>'))
  res.redirect(303,base+'return?'+query)
})
app.use(express.static(dist))
app.use((req,res)=>res.sendFile(dist+'index.html'))
app.listen(4180,'127.0.0.1',()=>console.log(process.pid,origin+'/try'))
