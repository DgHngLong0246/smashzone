import express from 'express'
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
import health from './routes/health.js'
import orders from './routes/orders.js'

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', config.trustProxy)
app.use(helmet())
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
app.use('/api/products', products)
app.use('/api/categories', categories)
app.use('/api/brands', brands)
app.use('/api/cart', cart)
app.use('/api/orders', orders)
app.use('/api/admin', admin)
app.use((_req, res) => res.status(404).json({ success: false, message: 'Không tìm thấy tài nguyên.' }))
app.use(errorHandler)

export default app
