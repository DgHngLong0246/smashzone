import assert from 'node:assert/strict'
import test from 'node:test'
import nodemailer from 'nodemailer'
import { prisma, password, request } from './fixture.js'

const post = (path, body) => request('/auth/' + path, { method: 'POST', body })
const email = 'recovery@example.test'
const inbox = []
const code = () => inbox.at(-1).text.match(/\b\d{6}\b/)[0]
const verify = otp => post('verify-otp', { email, otp })

test('OTP recovery, throttling, expiry, single use and session revocation', async t => {
  for (const name of ['SMTP_USER','SMTP_PASSWORD','RESEND_API_KEY','SMTP_FROM']) delete process.env[name]
  assert.equal((await post('forgot-password', { email: 'missing@example.test' })).status, 503)
  Object.assign(process.env, { SMTP_HOST: 'localhost', SMTP_PORT: '587', SMTP_FROM: 'shop@example.test' })
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async mail => inbox.push(mail) }))
  const account = await post('register', { email, password, name: 'OTP Tester' })
  assert.equal(account.status, 201)
  const where = { userId: account.data.id }
  const { issueCode } = await import('../src/services/passwordRecovery.js')
  async function renew() {
    await prisma.passwordResetToken.updateMany({ where, data: { sentAt: new Date(Date.now()-61000) } })
    await issueCode(email)
    return code()
  }
  assert.equal((await post('forgot-password', { email: 'bad' })).status, 400)
  const unknown = await post('forgot-password', { email: 'nobody@example.test' })
  assert.equal(inbox.length, 0)
  const known = await post('resend-otp', { email })
  assert.equal(known.status, 202)
  assert.deepEqual(known.data, unknown.data)
  assert.equal((await post('forgot-password', { email: email.toUpperCase() })).status, 429)
  await issueCode(email)
  assert.equal(inbox.length, 1)
  const first = code()
  assert.ok(inbox[0].html.includes(first))
  const row = await prisma.passwordResetToken.findFirst({ where })
  assert.equal(row.tokenHash.length, 64)
  const wrong = first === '000000' ? '111111' : '000000'
  for (let i=0; i<5; i++) assert.equal((await verify(wrong)).status, 400)
  assert.equal((await verify(first)).status, 400)
  let current = await renew()
  if (current === first) current = await renew()
  assert.equal((await verify(first)).status, 400)
  const expire = () => prisma.passwordResetToken.updateMany({ where, data: { expiresAt: new Date(0) } })
  await expire()
  assert.equal((await verify(current)).status, 400)
  const expired = await verify(await renew())
  assert.equal(expired.status, 200)
  await expire()
  const newPassword = password + 'Changed'
  assert.equal((await post('reset-password', { email, newPassword })).status, 400)
  assert.equal((await post('reset-password', { ...expired.data, newPassword })).status, 400)
  const last = await renew()
  const responses = await Promise.all([verify(last), verify(last)])
  assert.deepEqual(responses.map(r => r.status).sort(), [200,400])
  const { token } = responses.find(r => r.status === 200).data
  assert.equal((await post('reset-password', { token, newPassword: 'short' })).status, 400)
  const reset = () => post('reset-password', { token, newPassword })
  assert.deepEqual((await Promise.all([reset(),reset()])).map(r => r.status).sort(), [200,400])
  assert.equal((await reset()).status, 400)
  assert.match(inbox.at(-1).text, /phiên đăng nhập cũ/)
  assert.equal((await request('/auth/me', { cookie: account.cookie })).status, 401)
  assert.equal((await post('login', { email, password })).status, 401)
  assert.equal((await post('login', { email, password: newPassword })).status, 200)
})

test('HTTPS delivery sends both email formats', async t => {
  const { resetMailer } = await import('../src/services/email.js')
  Object.assign(process.env, { RESEND_API_KEY: 'test-only', SMTP_FROM: 'shop@example.test' })
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails')
    const mail = JSON.parse(options.body)
    assert.ok(mail.html.includes('123456') && mail.text.includes('123456'))
    assert.equal(mail.to, email)
    return Response.json({ id: 'test-message' })
  })
  await resetMailer()(email, '123456')
})

test('SMTP failure revokes undelivered OTP and pauses requests', async t => {
  const email = 'outage@example.test'
  for (const name of ['SMTP_USER','SMTP_PASSWORD','RESEND_API_KEY']) delete process.env[name]
  Object.assign(process.env, { SMTP_HOST: 'localhost', SMTP_PORT: '587', SMTP_FROM: 'shop@example.test' })
  const account = await post('register', { email, password, name: 'Outage Tester' })
  assert.equal(account.status, 201)
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async () => { throw new Error('timeout') } }))
  const { issueCode } = await import('../src/services/passwordRecovery.js')
  await issueCode(email)
  assert.equal((await post('forgot-password', { email: 'another@example.test' })).status, 503)
  const where = { userId: account.data.id }
  for (let i=0; i<20 && await prisma.passwordResetToken.count({ where }); i++) {
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  assert.equal(await prisma.passwordResetToken.count({ where }), 0)
})
