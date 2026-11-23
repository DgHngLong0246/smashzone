const upstream = new URL(process.env.RENDER_API_ORIGIN || 'https://missing.invalid')

if (!process.env.RENDER_API_ORIGIN || upstream.protocol !== 'https:' ||
  upstream.pathname !== '/' || upstream.username || upstream.password || upstream.search || upstream.hash) {
  throw new Error('Set RENDER_API_ORIGIN to the HTTPS origin of your Render API.')
}

export const config = {
  framework: 'vite',
  installCommand: 'npm ci --include=dev',
  buildCommand: 'npm run build',
  outputDirectory: 'client/dist',
  rewrites: [
    { source: '/api/:path*', destination: upstream.origin + '/api/:path*' },
    { source: '/(.*)', destination: '/index.html' },
  ],
}
