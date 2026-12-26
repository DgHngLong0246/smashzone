import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import { authenticate } from '../middleware/auth.js'
import { prisma } from '../config/prisma.js'
import { clearSessionCookie, cookieName, readSession, requireSecret, startSession, userSelect } from '../services/sessions.js'
import { hashToken, issueCode, verifyCode } from '../services/passwordRecovery.js'
import { notifyPasswordChange } from '../services/email.js'
import { HttpError, ok } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { credentials, forget, passwordChange, profile, registration, reset, verifyOtp } from '../validators/auth.js'

const router = Router()
const sensitive = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.' },
})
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
  await startSession(user.id, res, passwordHash)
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

const sendLimit = rateLimit({
  windowMs: 900_000, limit: 12, legacyHeaders: false,
  message: { success: false, message: 'Bạn đã yêu cầu quá nhiều mã. Vui lòng thử lại sau.' },
})
const cooldown = rateLimit({
  windowMs: 60_000, limit: 1, legacyHeaders: false, keyGenerator: req => hashToken(req.body.email),
  message: { success: false, message: 'Vui lòng chờ 60 giây giữa hai lần gửi mã.' },
})
const verifyLimit = rateLimit({
  windowMs: 900_000, limit: 30, legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều lần xác minh. Vui lòng thử lại sau.' },
})

router.post(['/forgot-password', '/resend-otp'], sendLimit, (req, res, next) => {
  req.body = forget.parse(req.body)
  next()
}, cooldown, async (req, res) => {
  await issueCode(req.body.email)
  return ok(res, { message: 'Nếu tài khoản hợp lệ, hãy kiểm tra hộp thư và thư rác để nhận mã.' }, 202)
})

router.post('/verify-otp', verifyLimit, async (req, res) => {
  const { email, otp } = verifyOtp.parse(req.body)
  const token = await verifyCode(email, otp)
  if (!token) throw new HttpError(400, 'Mã sai, hết hạn hoặc đã vượt quá 5 lần thử. Hãy kiểm tra hoặc yêu cầu mã mới.')
  res.set('Cache-Control', 'no-store')
  return ok(res, { token })
})

router.post('/reset-password', sensitive, async (req, res) => {
  const { token, newPassword } = reset.parse(req.body)
  const tokenHash = hashToken(token)
  const where = { tokenHash, attempts: null, usedAt: null, user: { isActive: true } }
  const tokenRow = await prisma.passwordResetToken.findFirst({
    where: { ...where, expiresAt: { gt: new Date() } }, select: { userId: true, user: { select: { email: true } } },
  })
  if (!tokenRow) throw new HttpError(400, 'Phiên xác thực không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới.')
  const passwordHash = await bcrypt.hash(newPassword, 12)
  await serializable(async tx => {
    const result = await tx.passwordResetToken.updateMany({
      where: { ...where, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() },
    })
    if (!result.count) throw new HttpError(400, 'Phiên xác thực không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới.')
    await tx.user.update({ where: { id: tokenRow.userId, isActive: true }, data: { passwordHash } })
    await tx.passwordResetToken.deleteMany({ where: { userId: tokenRow.userId } })
    await tx.session.deleteMany({ where: { userId: tokenRow.userId } })
  })
  void notifyPasswordChange(tokenRow.user.email)
  clearSessionCookie(res)
  return ok(res, null)
})

export default router
