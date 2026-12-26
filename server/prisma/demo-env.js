// Import before Prisma or any module that reads the environment.
const { DEMO_DATABASE_URL, NODE_ENV, DATABASE_URL, DIRECT_DATABASE_URL } = process.env
if (!DEMO_DATABASE_URL || NODE_ENV === 'production') throw Error('Cần tạo server/.env.demo cho môi trường cục bộ.')
const url = new URL(DEMO_DATABASE_URL)
if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['127.0.0.1','localhost'].includes(url.hostname)
  || url.pathname !== '/smashzone_demo' || !['?schema=smashzone_demo','?schema=smashzone_demo_small'].includes(url.search)
  || [DATABASE_URL, DIRECT_DATABASE_URL].some(value => value && new URL(value).pathname === url.pathname)) {
  throw Error('Chỉ dùng PostgreSQL cục bộ với database smashzone_demo và schema demo riêng.')
}
process.env.DATABASE_URL = url.href
process.env.DIRECT_DATABASE_URL = url.href
for (const key of Object.keys(process.env)) {
  if (/^(VNPAY|VIETQR|CLOUDINARY|SMTP|RESEND)_/.test(key)) delete process.env[key]
}
