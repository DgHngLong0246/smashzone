import { offers } from './routes/promotions.js'
import express from 'express'
import { randomUUID } from 'node:crypto'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { config, isAllowedOrigin } from './config/environment.js'
import { csrf } from './middleware/csrf.js'
import { errorHandler } from './middleware/errors.js'
import admin from './routes/admin.js'
import auth from './routes/auth.js'
import cart from './routes/cart.js'
import { brands, categories, products } from './routes/catalog.js'
import delivery from './routes/delivery.js'
import health from './routes/health.js'
import orders from './routes/orders.js'
import payments from './routes/payments.js'
import shopping from './routes/shopping.js'

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', config.trustProxy)
app.use(helmet())
app.use('/api', (req, res, next) => {
  const id = randomUUID()
  const started = performance.now()
  res.set('X-Request-Id', id)
  res.on('finish', () => {
    const durationMs = Math.round(performance.now() - started)
    const entry = { id, method: req.method, status: res.statusCode, durationMs }
    if (res.statusCode >= 500) console.error(JSON.stringify({ event: 'api_error', ...entry }))
    else if (durationMs >= 800) console.warn(JSON.stringify({ event: 'api_slow', ...entry }))
  })
  next()
})
app.use(cors({
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  credentials: true,
}))
app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' },
}))
app.use('/api', csrf)
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
app.use('/api/auth', (_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
}, auth)
app.use('/api/health', health)
app.use('/api/offers', offers)
app.use('/api/products', products)
app.use('/api/categories', categories)
app.use('/api/brands', brands)
app.use('/api/cart', cart)
app.use('/api/orders', orders)
app.use('/api/payments', payments)
app.use('/api/shopping', shopping)
app.use('/api/delivery', delivery)
app.use('/api/admin', admin)
app.use((_req, res) => res.status(404).json({ success: false, message: 'Không tìm thấy tài nguyên.' }))
app.use(errorHandler)

export default app
