import nodemailer from 'nodemailer'
import { HttpError } from '../utils/http.js'

const unavailable = () => new HttpError(503, 'Dịch vụ email tạm thời không khả dụng. Vui lòng thử lại sau.')
let retryAfter = 0

function message(otp) {
  const title = otp ? 'Xác nhận khôi phục mật khẩu' : 'Mật khẩu SmashZone đã được thay đổi'
  const intro = otp ? 'Dùng mã dưới đây để đặt lại mật khẩu SmashZone của bạn.'
    : 'Mật khẩu của bạn vừa được đổi. Tất cả phiên đăng nhập cũ đã kết thúc.'
  const warning = otp ? 'Mã có hiệu lực trong 5 phút. Không chia sẻ mã với bất kỳ ai.'
    : 'Nếu bạn không thực hiện thay đổi này, hãy bảo vệ hộp thư và khôi phục mật khẩu ngay.'
  const note = otp ? 'Nếu bạn không yêu cầu đổi mật khẩu, hãy bỏ qua email này.' : ''
  const footer = 'SmashZone · Cửa hàng cầu lông'
  return {
    subject: title,
    text: [title, 'Xin chào bạn,', intro, otp, warning, note, footer].filter(Boolean).join('\n\n'),
    html: `<div lang="vi" style="max-width:520px;margin:auto;font:16px/1.6 Arial,sans-serif;color:#172554;background:#f5f3ff;border-radius:18px;overflow:hidden">
      <div style="padding:20px 24px;background-color:#6335d1;background-image:linear-gradient(105deg,#7532da,#2154c6);color:white;font-size:24px;font-weight:bold;font-style:italic">SmashZone</div>
      <div style="padding:0 24px 18px"><h1 style="font-size:21px">${title}</h1>
      <p>Xin chào bạn,</p><p>${intro}</p>
      ${otp ? '<div style="background:white;color:#5726b6;font:bold 32px/2 monospace;letter-spacing:5px;text-align:center;border-radius:12px">'+otp+'</div>' : ''}
      <p><strong>${warning}</strong></p><p>${note}</p>
      <small style="color:#475569">${footer}</small></div></div>`,
  }
}

export function resetMailer() {
  const { SMTP_FROM: from, RESEND_API_KEY, SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD } = process.env
  const port = Number(SMTP_PORT || (SMTP_SECURE === 'true' ? 465 : 587))
  if (!from || (!RESEND_API_KEY && (!SMTP_HOST || Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)
    || !Number.isInteger(port) || port < 1 || port > 65535))) {
    throw new HttpError(503, 'Dịch vụ email chưa được cấu hình.')
  }
  if (retryAfter > Date.now()) throw unavailable()
  const transport = !RESEND_API_KEY && nodemailer.createTransport({
    host: SMTP_HOST, port, secure: SMTP_SECURE === 'true',
    requireTLS: process.env.NODE_ENV === 'production',
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
  })
  return async (to, otp) => {
    const mail = { from, to, ...message(otp) }
    try {
      if (transport) {
        await transport.sendMail(mail)
      } else {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST', signal: AbortSignal.timeout(10000),
          headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify(mail),
        })
        if (!response.ok || !(await response.json()).id) throw unavailable()
      }
    } catch (error) {
      if (error.code !== 'EENVELOPE') retryAfter = Date.now() + 30_000
      throw unavailable()
    }
  }
}

export async function notifyPasswordChange(email) {
  try { await resetMailer()(email) }
  catch { console.error('Không thể gửi thông báo thay đổi mật khẩu.') }
}
