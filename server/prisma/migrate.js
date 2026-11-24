import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const env = { ...process.env }
const configured = env.DIRECT_DATABASE_URL || env.DATABASE_URL
if (!configured) throw new Error('Cần cấu hình DATABASE_URL hoặc DIRECT_DATABASE_URL.')

const url = new URL(configured)
if (!env.DIRECT_DATABASE_URL && /^(ep-[a-z0-9-]+)-pooler(?=\.[a-z0-9.-]+\.neon\.tech$)/i.test(url.hostname)) {
  url.hostname = url.hostname.replace(/-pooler(?=\.)/, '')
  url.searchParams.delete('pgbouncer')
}
env.DATABASE_URL = url.href

const cli = fileURLToPath(import.meta.resolve('prisma/build/index.js'))
const result = spawnSync(process.execPath, [cli, 'migrate', ...process.argv.slice(2)], { env, stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
