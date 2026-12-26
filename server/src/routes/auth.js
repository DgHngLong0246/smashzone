import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import { authenticate } from '../middleware/auth.js'
import { prisma } from '../config/prisma.js'
import { clearSessionCookie, cookieName, readSession, requireSecret, startSession, userSelect } from '../services/sessions.js'
import { HttpError, ok } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { credentials, emailChange, passwordChange, profile, publicPasswordChange, registration } from '../validators/auth.js'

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

const passwordLimit = rateLimit({
  windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.' },
})

async function changePassword(req, res) {
  const schema = req.user ? passwordChange : publicPasswordChange
  const { email, currentPassword, newPassword, confirmation } = schema.parse(req.body)
  if (confirmation !== undefined && confirmation !== newPassword) {
    throw new HttpError(400, 'Mật khẩu nhập lại chưa khớp.')
  }
  if (currentPassword === newPassword) throw new HttpError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại.')
  const user = await prisma.user.findUnique({
    where: req.user ? { id: req.user.id } : { email },
    select: { id: true, email: true, passwordHash: true, isActive: true },
  })
  const hash = user?.passwordHash ?? await (dummyHash ??= bcrypt.hash('smashzone-invalid-account', 12))
  if (!(await bcrypt.compare(currentPassword, hash)) || !user?.isActive) {
    throw new HttpError(400, 'Email hoặc mật khẩu hiện tại không chính xác')
  }
  const passwordHash = await bcrypt.hash(newPassword, 12)
  await serializable(async tx => {
    const result = await tx.user.updateMany({
      where: { id: user.id, email: user.email, passwordHash: user.passwordHash, isActive: true },
      data: { passwordHash },
    })
    if (!result.count) throw new HttpError(409, 'Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.')
    await tx.session.deleteMany({ where: { userId: user.id } })
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id } })
  })
  clearSessionCookie(res)
  return ok(res, null)
}

router.post('/change-password', passwordLimit, changePassword)
router.patch('/change-password', authenticate, passwordLimit, changePassword)

export default router
