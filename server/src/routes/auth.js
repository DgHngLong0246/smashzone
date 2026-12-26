import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import { createHash, randomBytes } from 'node:crypto'
import { authenticate } from '../middleware/auth.js'
import { prisma } from '../config/prisma.js'
import { clearSessionCookie, cookieName, readSession, requireSecret, startSession, userSelect } from '../services/sessions.js'
import { resetMailer } from '../services/email.js'
import { HttpError, ok } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { credentials, emailChange, forget, passwordChange, profile, registration, reset } from '../validators/auth.js'

const router = Router()
const sensitive = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.' },
})
const hashToken = token => createHash('sha256').update(token).digest('hex')
let dummyHash

router.post('/register', sensitive, async (req, res) => {
  requireSecret()
  const { password, ...info } = registration.parse(req.body)
  const passwordHash = await bcrypt.hash(password, 12)
  const user = await prisma.user.create({ data: { ...info, passwordHash }, select: userSelect })
  await startSession(user.id, res)
  return ok(res, user, 201)
})

router.post('/login', sensitive, async (req, res) => {
  requireSecret()
  const { email, password } = credentials.parse(req.body)
  const user = await prisma.user.findUnique({ where: { email }, select: { ...userSelect, passwordHash: true } })
  const hash = user?.passwordHash ?? await (dummyHash ??= bcrypt.hash('smashzone-invalid-account', 12))
  if (!(await bcrypt.compare(password, hash)) || !user?.isActive) {
    throw new HttpError(401, 'Email hoặc mật khẩu không hợp lệ.')
  }
  const { passwordHash, ...publicUser } = user
  await startSession(user.id, res, passwordHash, email)
  return ok(res, publicUser)
})

router.post('/logout', async (req, res) => {
  const session = await readSession(req.cookies[cookieName])
  if (session) await prisma.session.deleteMany({ where: { id: session.id } })
  clearSessionCookie(res)
  return ok(res, null)
})

router.get('/me', authenticate, (req, res) => ok(res, req.user))

router.patch('/me', authenticate, async (req, res) => {
  const data = profile.parse(req.body)
  return ok(res, await prisma.user.update({ where: { id: req.user.id, isActive: true }, data, select: userSelect }))
})

router.patch('/change-email', authenticate, sensitive, async (req, res) => {
  const { newEmail, currentPassword } = emailChange.parse(req.body)
  const { id, email } = req.user
  const user = await prisma.user.findUnique({ where: { id }, select: { passwordHash: true } })
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'Mật khẩu hiện tại không đúng.')
  }
  if (email === newEmail) throw new HttpError(400, 'Email mới phải khác email hiện tại.')
  try {
    const updated = await serializable(async tx => {
      const result = await tx.user.updateMany({
        where: { id, email, isActive: true, passwordHash: user.passwordHash }, data: { email: newEmail },
      })
      if (!result.count) throw new HttpError(409, 'Tài khoản vừa thay đổi. Vui lòng tải lại trang.')
      await tx.passwordResetToken.deleteMany({ where: { userId: id } })
      await tx.session.deleteMany({ where: { userId: id, id: { not: req.sessionId } } })
      return tx.user.findUniqueOrThrow({ where: { id }, select: userSelect })
    })
    return ok(res, updated)
  } catch (error) {
    if (error.code === 'P2002') throw new HttpError(409, 'Email này đã được sử dụng.')
    throw error
  }
})

router.patch('/change-password', authenticate, sensitive, async (req, res) => {
  const { currentPassword, newPassword } = passwordChange.parse(req.body)
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user.id }, select: { passwordHash: true } })
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new HttpError(400, 'Mật khẩu hiện tại không đúng.')
  const passwordHash = await bcrypt.hash(newPassword, 12)
  await serializable(async tx => {
    const result = await tx.user.updateMany({ where: { id: req.user.id, passwordHash: user.passwordHash, isActive: true }, data: { passwordHash } })
    if (!result.count) throw new HttpError(409, 'Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.')
    await tx.session.deleteMany({ where: { userId: req.user.id } })
    await tx.passwordResetToken.deleteMany({ where: { userId: req.user.id } })
  })
  clearSessionCookie(res)
  return ok(res, null)
})

router.post('/forgot-password', sensitive, async (req, res) => {
  const { email } = forget.parse(req.body)
  const sendReset = resetMailer()
  const token = randomBytes(32).toString('hex')
  const tokenHash = hashToken(token)
  const created = await serializable(async tx => {
    const user = await tx.user.findUnique({ where: { email }, select: { id: true, isActive: true } })
    if (!user?.isActive) return false
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id } })
    await tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60_000) },
    })
    return true
  })
  if (created) {
    // Return the same response regardless of account existence or SMTP delivery.
    void sendReset(email, token).catch(async error => {
      console.error('Password reset email failed:', error.code || error.name)
      await prisma.passwordResetToken.deleteMany({ where: { tokenHash } }).catch(() => {})
    })
  }
  return ok(res, { message: 'Nếu tài khoản hợp lệ, hướng dẫn sẽ được gửi qua email.' }, 202)
})

router.post('/reset-password', sensitive, async (req, res) => {
  const { token, newPassword } = reset.parse(req.body)
  const tokenHash = hashToken(token)
  const where = { tokenHash, usedAt: null, user: { isActive: true } }
  const tokenRow = await prisma.passwordResetToken.findFirst({
    where: { ...where, expiresAt: { gt: new Date() } }, select: { userId: true },
  })
  if (!tokenRow) throw new HttpError(400, 'Liên kết không hợp lệ hoặc đã hết hạn.')
  const passwordHash = await bcrypt.hash(newPassword, 12)
  await serializable(async tx => {
    const result = await tx.passwordResetToken.updateMany({
      where: { ...where, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() },
    })
    if (!result.count) throw new HttpError(400, 'Liên kết không hợp lệ hoặc đã hết hạn.')
    await tx.user.update({ where: { id: tokenRow.userId, isActive: true }, data: { passwordHash } })
    await tx.passwordResetToken.deleteMany({ where: { userId: tokenRow.userId } })
    await tx.session.deleteMany({ where: { userId: tokenRow.userId } })
  })
  clearSessionCookie(res)
  return ok(res, null)
})

export default router
