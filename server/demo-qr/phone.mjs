import express from 'express'
import { randomBytes } from 'node:crypto'
import { isIPv4 } from 'node:net'
import qrcode from 'qrcode-generator'

// Only a short-lived, single-payment confirmation is reachable over the LAN.
export function startPhone(desktop, origin, page, ip) {
  if (!isIPv4(ip) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) {
    throw Error('Cần địa chỉ IPv4 nội bộ của máy tính.')
  }
  const mobile = express()
  const address = 'http://' + ip + ':4182'
  const tickets = new Map()
  const token = () => randomBytes(20).toString('hex')
  const show = (res, html) => res.send(page(html, true))
  mobile.use((req,res,next) => {
    if (req.headers.host !== ip + ':4182') return res.sendStatus(403)
    res.set({'Cache-Control':'no-store','Referrer-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"})
    next()
  })
  mobile.all('/q/:token', async (req,res) => {
    const t = tickets.get(req.params.token)
    if (!t || t.expires <= Date.now()) return show(res.status(410),'<p>Mã hết hạn. Vui lòng tạo đơn mới.</p>')
    if (t.result) return show(res,'<h2>Đã thanh toán thử</h2>' + t.summary)
    if (req.method === 'GET') return show(res,t.summary +
      '<form method="post"><button>Xác nhận thanh toán thử</button></form>')
    if (req.method !== 'POST' || req.headers.origin !== address) return res.sendStatus(403)
    if (t.busy) return show(res.status(409),'<p>Đang xử lý giao dịch.</p>')
    t.busy = true
    try {
      // Reuse the signed demo checkout, including its amount, expiry and IPN checks.
      const response = await fetch(origin + t.path, { method:'POST', redirect:'manual',
        headers:{origin}, signal:AbortSignal.timeout(15000) })
      const location = response.headers.get('location')
      if (response.status !== 303 || !location?.startsWith(origin + '/api/payments/vnpay/return?')) {
        return show(res.status(409),'<p>Hãy kiểm tra trạng thái đơn trên máy tính.</p>')
      }
      t.result = location
      show(res,'<h2>Thanh toán thử thành công</h2>' + t.summary + '<p>Bạn có thể đóng trang này.</p>')
    } catch {
      show(res.status(503),'<p>Không kết nối được. Kiểm tra lại đơn trên máy tính.</p>')
    } finally { t.busy = false }
  })
  mobile.listen(4182,ip)
  desktop.get('/qr-status/:id',(req,res)=>{
    const t = tickets.get(req.params.id)
    if (!t || t.watch !== req.params.id) return res.sendStatus(404)
    res.json({result:t.result, seconds:Math.max(0,Math.ceil((t.expires-Date.now())/1000))})
  })
  return (path,summary,expiresAt) => {
    const scan = token(), watch = token()
    const t = {path,summary,watch,expires:expiresAt.getTime(),result:null}
    tickets.set(scan,t)
    tickets.set(watch,t)
    setTimeout(()=>{tickets.delete(scan);tickets.delete(watch)},Math.max(0,t.expires-Date.now())+60000).unref()
    const code = qrcode(0,'M')
    code.addData(address+'/q/'+scan)
    code.make()
    return `<div style="text-align:center"><p>Dùng camera điện thoại cùng Wi-Fi để quét mã và xác nhận.</p>
    <div id="qr">${code.createSvgTag(5)}</div>
    <p id="state" role="status">Đang chờ quét mã…</p></div>
    <script>
    async function poll(){
      const state=document.getElementById('state')
      try {
        const r=await fetch('/qr-status/${watch}')
        const data=r.ok ? await r.json() : {}
        if(data.result) return location.replace(data.result)
        if(!data.seconds){
          document.getElementById('qr').remove()
          state.innerHTML='<a href="/try">Mã hết hạn · Tạo đơn khác</a>'
          return
        }
        state.textContent='Chờ xác nhận · '+Math.floor(data.seconds/60)+':'+String(data.seconds%60).padStart(2,'0')
      } catch {state.textContent='Đang kết nối lại…'}
      setTimeout(poll,1500)
    }
    poll()
    </script>`
  }
}
