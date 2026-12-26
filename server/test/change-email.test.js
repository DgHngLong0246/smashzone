import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prisma, request, password } from './fixture.js'

test('email change requires current credentials, retains password and invalidates stale access', async () => {
  const email = 'before@example.test'
  const newEmail = 'after@example.test'
  const register = email => request('/auth/register', { method: 'POST', body: { name: 'Email Tester', email, password } })
  const login = email => request('/auth/login', { method: 'POST', body: { email, password } })
  const account = await register(email)
  const other = await login(email)
  await register('taken@example.test')
  const change = (address, currentPassword = password, cookie = account.cookie) =>
    request('/auth/change-email', { method: 'PATCH', body: { newEmail: address, currentPassword }, cookie })
  assert.equal((await change(newEmail, password, '')).status, 401)
  assert.equal((await change(newEmail, 'wrong')).status, 400)
  assert.equal((await change(email)).status, 400)
  assert.equal((await change('invalid')).status, 400)
  assert.equal((await change('taken@example.test')).status, 409)
  const userId = account.data.id
  await prisma.passwordResetToken.create({ data: { userId, tokenHash: 'old-link', expiresAt: new Date(Date.now()+60000) } })
  const updated = await change(' AFTER@example.test ')
  assert.equal(updated.status, 200)
  assert.equal(updated.data.email, newEmail)
  assert.ok(!('passwordHash' in updated.data))
  assert.equal(await prisma.passwordResetToken.count({ where: { userId } }), 0)
  assert.equal((await request('/auth/me', { cookie: account.cookie })).data.email, newEmail)
  assert.equal((await request('/auth/me', { cookie: other.cookie })).status, 401)
  assert.equal((await login(email)).status, 401)
  assert.equal((await login(newEmail)).status, 200)
})
