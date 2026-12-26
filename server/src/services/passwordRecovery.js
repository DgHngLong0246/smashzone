import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { config } from '../config/environment.js'
import { prisma } from '../config/prisma.js'
import { serializable } from '../utils/transaction.js'
import { resetMailer } from './email.js'
import { requireSecret } from './sessions.js'

const lifetime = 300_000
export const hashToken = token => createHash('sha256').update(token).digest('hex')
const hashOtp = (id, userId, otp) => createHmac('sha256', config.jwtSecret)
  .update(['password-otp', id, userId, otp].join(':')).digest()

export async function issueCode(email) {
  requireSecret()
  const send = resetMailer()
  const id = randomUUID()
  const otp = String(randomInt(1_000_000)).padStart(6, '0')
  const created = await serializable(async tx => {
    const user = await tx.user.findUnique({ where: { email }, select: { id: true, isActive: true } })
    if (!user?.isActive) return false
    const userId = user.id
    const recent = await tx.passwordResetToken.findFirst({
      where: { userId, sentAt: { gt: new Date(Date.now() - 60_000) } },
    })
    if (recent) return false
    await tx.passwordResetToken.deleteMany({ where: { userId } })
    await tx.passwordResetToken.create({ data: {
      id, userId, tokenHash: hashOtp(id, userId, otp).toString('hex'),
      attempts: 0, expiresAt: new Date(Date.now() + lifetime),
    } })
    return true
  })
  // Keep recipient-specific delivery errors and provider latency out of the public response.
  if (created) void send(email, otp).catch(async () => {
    console.error('Không thể gửi email OTP.')
    await prisma.passwordResetToken.deleteMany({ where: { id, attempts: { not: null } } })
      .catch(() => console.error('Không thể thu hồi mã chưa gửi.'))
  })
}

export async function verifyCode(email, otp) {
  requireSecret()
  return serializable(async tx => {
    const row = await tx.passwordResetToken.findFirst({
      where: { user: { email, isActive: true }, attempts: { lt: 5 }, usedAt: null, expiresAt: { gt: new Date() } },
    })
    if (!row) return null
    const where = { id: row.id, attempts: row.attempts, expiresAt: { gt: new Date() } }
    if (!timingSafeEqual(hashOtp(row.id, row.userId, otp), Buffer.from(row.tokenHash, 'hex'))) {
      await tx.passwordResetToken.updateMany({ where, data: { attempts: { increment: 1 } } })
      return null // Commit the failed attempt before returning a validation error.
    }
    const token = randomBytes(32).toString('hex')
    const result = await tx.passwordResetToken.updateMany({
      where, data: { attempts: null, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + lifetime) },
    })
    return result.count ? token : null
  })
}
