import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

for (const root of ['server/src', 'server/prisma', 'server/test', 'scripts', 'shared']) {
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.m?js$/.test(entry.name)) continue
    const result = spawnSync(process.execPath, ['--check', join(entry.parentPath, entry.name)], { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exitCode = 1
  }
}
