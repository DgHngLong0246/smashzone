import http from 'k6/http'
import { check, sleep } from 'k6'

export function profile(stages) {
  return { stages, thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<800'] } }
}

export function browse() {
  const base = __ENV.STAGING_URL
  if (!base || __ENV.ALLOW_STAGING_LOAD !== '1') throw new Error('Set STAGING_URL and ALLOW_STAGING_LOAD=1 for an authorized staging environment')
  const choice = Math.random()
  const path = choice < 0.30 ? '/api/shopping/best-sellers?period=30'
    : choice < 0.60 ? '/api/categories?limit=8'
      : choice < 0.80 && __ENV.PRODUCT_SLUG ? '/api/products/' + encodeURIComponent(__ENV.PRODUCT_SLUG)
        : choice < 0.90 ? '/api/products?limit=12' : '/api/products?q=vot&limit=12'
  const response = http.get(base.replace(/\/$/, '') + path, { timeout: '10s' })
  check(response, { 'returns JSON success': result => result.status === 200 && result.json('success') === true })
  sleep(1 + Math.random() * 2)
}
