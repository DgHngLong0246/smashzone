const defaultApiOrigin = 'https://smashzone-api-0zra.onrender.com'
const target = process.env.SMASHZONE_API_ORIGIN
  || (process.env.VITE_API_URL?.startsWith('https://') ? undefined : defaultApiOrigin)
const api = target ? new URL(target) : undefined
if (api && (api.protocol !== 'https:' || api.origin !== target.replace(/\/$/, ''))) {
  throw new Error('SMASHZONE_API_ORIGIN must be an HTTPS origin')
}

export const config = {
  framework: 'vite',
  installCommand: 'npm ci --include=dev',
  buildCommand: 'npm run build',
  outputDirectory: 'client/dist',
  rewrites: [
    ...(api ? [{ source: '/api/:path*', destination: api.origin + '/api/:path*' }] : []),
    { source: '/:path((?!api(?:/|$)).*)', destination: '/index.html' },
  ],
}
