const production = process.env.NODE_ENV === 'production'

export const config = {
  production,
  origins: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map(value => value.trim()).filter(Boolean),
  jwtSecret: process.env.JWT_SECRET || '',
  crossSiteCookie: process.env.COOKIE_CROSS_SITE === 'true',
  trustProxy: process.env.TRUST_PROXY === '1' ? 1 : false,
}

export function isAllowedOrigin(origin) {
  if (config.origins.includes(origin)) return true
  // Vite can choose another port when 5173 is busy.
  return !production && /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(origin ?? '')
}
