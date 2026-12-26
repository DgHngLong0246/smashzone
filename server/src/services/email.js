import nodemailer from 'nodemailer'
import { HttpError } from '../utils/http.js'

export function resetMailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, PASSWORD_RESET_URL } = process.env
  if (!SMTP_HOST || !SMTP_FROM || !PASSWORD_RESET_URL || Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) {
    throw new HttpError(503, 'Chức năng đặt lại mật khẩu qua email chưa được cấu hình.')
  }
  let url
  try { url = new URL(PASSWORD_RESET_URL) } catch { throw new HttpError(503, 'PASSWORD_RESET_URL không hợp lệ.') }
  if (!['https:', 'http:'].includes(url.protocol) || (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')) {
    throw new HttpError(503, 'PASSWORD_RESET_URL không hợp lệ.')
  }
  const transport = nodemailer.createTransport({
    host: SMTP_HOST, port: Number(SMTP_PORT || (SMTP_SECURE === 'true' ? 465 : 587)),
    secure: SMTP_SECURE === 'true',
    requireTLS: process.env.NODE_ENV === 'production',
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
  })
  return async (email, token) => {
    url.searchParams.set('token', token)
    await transport.sendMail({
      from: SMTP_FROM, to: email, subject: 'Đặt lại mật khẩu SmashZone',
      text: 'Dùng liên kết sau trong vòng 30 phút để đặt lại mật khẩu:\n' + url.href,
    })
  }
}
