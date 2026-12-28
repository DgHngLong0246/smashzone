import { cookieName, readSession } from '../services/sessions.js'
import { HttpError } from '../utils/http.js'

export async function authenticate(req, res, next) {
  res.set('Cache-Control', 'no-store')
  const session = await readSession(req.cookies[cookieName])
  if (!session) throw new HttpError(401, 'Vui lòng đăng nhập.')
  if (session.user.role === 'SHIPPER' && !/^\/api\/(auth|delivery)(\/|$)/.test(req.originalUrl.split('?')[0])) {
    throw new HttpError(403, 'Chỉ dành cho khách hàng hoặc quản trị.')
  }
  req.user = session.user
  req.sessionId = session.id
  next()
}

export function adminOnly(req, _res, next) {
  if (req.user.role !== 'ADMIN') throw new HttpError(403, 'Tài khoản không có quyền quản trị.')
  next()
}
