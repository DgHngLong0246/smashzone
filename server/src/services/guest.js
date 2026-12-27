import jwt from 'jsonwebtoken'
import { requireSecret } from './sessions.js'
import { createHash, randomBytes } from 'node:crypto'
import { config } from '../config/environment.js'
import { HttpError } from '../utils/http.js'
import { cartProduct } from './cart.js'

const cookie = 'sz_guest'
export function beginGuest(req, res) {
  requireSecret()
  if (guestHash(req)) return
  const token = jwt.sign({}, config.jwtSecret, {
    audience: 'smashzone-guest', subject: randomBytes(32).toString('hex'), expiresIn: '30d',
  })
  res.cookie(cookie, token, {
    httpOnly: true, secure: config.production || config.crossSiteCookie, path: '/api',
    sameSite: config.crossSiteCookie ? 'none' : 'lax', maxAge: 30 * 86400000,
  })
}
export function guestHash(req) {
  const token = req.cookies[cookie]
  if (!token) return null
  requireSecret()
  try {
    const { sub } = jwt.verify(token, config.jwtSecret, { audience: 'smashzone-guest', algorithms: ['HS256'] })
    return createHash('sha256').update(sub).digest('hex')
  } catch { return null }
}
export function guestOwner(req) {
  const hash = guestHash(req)
  if (!hash) throw new HttpError(403, 'Vui lòng dùng trình duyệt đã đặt hàng và cho phép cookie.')
  return { guestHash: hash, userId: null }
}
export async function guestCart(db, lines) {
  const products = await db.product.findMany({
    where: { id: { in: lines.map(l => l.productId) }, isActive: true, archived: false, category: { isActive: true } },
    include: { ...cartProduct, variants: { where: { isActive: true } }, images: { take: 1, orderBy: { sortOrder: 'asc' } } },
  })
  const seen = new Set()
  return { items: lines.map(({ productId, variantId = null, quantity }) => {
    const id = JSON.stringify([productId, variantId])
    const product = products.find(p => p.id === productId)
    const variant = product?.variants.find(v => v.id === variantId)
    if (seen.has(id) || !product || product.price == null || (product._count.variants ? !variant : variantId !== null))
      throw new HttpError(409, 'Mặt hàng không còn hợp lệ. Vui lòng kiểm tra lại giỏ.')
    seen.add(id)
    return { id, productId, variantId, quantity, product, variant }
  }) }
}
