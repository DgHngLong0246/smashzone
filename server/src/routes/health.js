import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { HttpError, ok } from '../utils/http.js'

const router = Router()
router.get('/', (_req, res) => res.json({ success: true, data: { status: 'ok' } }))
router.get('/ready', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (error) {
    console.error('Readiness database check failed:', error.code ?? error.name)
    throw new HttpError(503, 'Cơ sở dữ liệu chưa sẵn sàng.')
  }
  return ok(res, { status: 'ready' })
})
export default router
