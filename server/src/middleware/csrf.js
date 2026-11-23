import { isAllowedOrigin } from '../config/environment.js'
import { HttpError } from '../utils/http.js'

const safe = new Set(['GET', 'HEAD', 'OPTIONS'])

export function csrf(req, _res, next) {
  if (safe.has(req.method)) return next()
  const origin = req.get('origin')
  if ((origin && !isAllowedOrigin(origin)) || req.get('x-smashzone-request') !== '1') {
    return next(new HttpError(403, 'Yêu cầu không qua kiểm tra CSRF.'))
  }
  return next()
}
