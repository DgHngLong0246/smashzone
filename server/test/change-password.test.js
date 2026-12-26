import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prisma, request, password } from './fixture.js'

test('public password change requires credentials and revokes sessions and reset links', async () => {
  const email = 'change@example.test'
  const post = (path, body) => request('/auth/' + path, { method: 'POST', body })
  const account = await post('register', { email, password, name: 'Password Tester' })
  const second = await post('login', { email, password })
  const userId = account.data.id
  await prisma.passwordResetToken.create({ data: { userId, tokenHash: 'legacy', expiresAt: new Date(Date.now()+60000) } })
  const newPassword = password + 'new'
  const change = overrides => post('change-password', {
    email, currentPassword: password, newPassword, confirmation: newPassword, ...overrides,
  })
  const missing = await change({ email: 'unknown@example.test' })
  const wrong = await change({ currentPassword: 'incorrect' })
  assert.equal(missing.status, 400)
  assert.equal(wrong.status, 400)
  assert.equal(missing.message, wrong.message)
  assert.equal(missing.message, 'Email hoặc mật khẩu hiện tại không chính xác')
  for (const invalid of [
    { currentPassword: undefined }, { confirmation: undefined }, { confirmation: 'different' },
    { newPassword: 'short', confirmation: 'short' }, { newPassword: password, confirmation: password },
  ]) assert.equal((await change(invalid)).status, 400)
  assert.equal((await change({ email: email.toUpperCase() })).status, 200)
  assert.equal(await prisma.passwordResetToken.count({ where: { userId } }), 0)
  for (const { cookie } of [account, second]) assert.equal((await request('/auth/me', { cookie })).status, 401)
  assert.equal((await post('login', { email, password })).status, 401)
  assert.equal((await post('login', { email, password: newPassword })).status, 200)
  for (let i=0; i<2; i++) assert.equal((await change({})).status, 400)
  assert.equal((await change({})).status, 429)
})
