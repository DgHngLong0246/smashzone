import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'
import { config } from '../config/environment.js'
import { prisma } from '../config/prisma.js'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'

export const cookieName = 'smashzone_session'
const duration = 7 * 24 * 60 * 60
const cookieOptions = {
  path: '/api', httpOnly: true, secure: config.production || config.crossSiteCookie,
  sameSite: config.crossSiteCookie ? 'none' : 'lax',
}
const tokenOptions = { issuer: 'smashzone', audience: 'smashzone-web' }

export const userSelect = {
  id: true, name: true, email: true, phone: true, role: true, isActive: true, createdAt: true,
}

export function requireSecret() {
  if (Buffer.byteLength(config.jwtSecret, 'utf8') < 32) throw new HttpError(503, 'JWT_SECRET chưa được cấu hình (tối thiểu 32 byte).')
}

export async function startSession(userId, res, expectedHash = null, expectedEmail = null) {
  requireSecret()
  const id = randomUUID()
  const expiresAt = new Date(Date.now() + duration * 1000)
  await serializable(async tx => {
    const [user] = await tx.$queryRaw`
      SELECT "passwordHash", "email" FROM "User" WHERE id = ${userId} AND "isActive" FOR UPDATE
    `
    if (!user || (expectedEmail !== null && user.email !== expectedEmail) || (expectedHash !== null && user.passwordHash !== expectedHash)) {
      throw new HttpError(401, 'Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.')
    }
    await tx.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } })
    await tx.session.create({ data: { id, userId, expiresAt } })
  })
  const token = jwt.sign({}, config.jwtSecret, {
    ...tokenOptions, subject: userId, jwtid: id, algorithm: 'HS256', expiresIn: duration,
  })
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: duration * 1000 })
}

export function clearSessionCookie(res) {
  res.clearCookie(cookieName, cookieOptions)
}

export async function readSession(token) {
  if (!token) return null
  requireSecret()
  let claims
  try {
    claims = jwt.verify(token, config.jwtSecret, { ...tokenOptions, algorithms: ['HS256'] })
  } catch {
    return null
  }
  if (typeof claims !== 'object' || !claims.jti || !claims.sub) return null
  return prisma.session.findFirst({
    where: { id: claims.jti, userId: claims.sub, expiresAt: { gt: new Date() }, user: { isActive: true } },
    select: { id: true, user: { select: userSelect } },
  })
}
