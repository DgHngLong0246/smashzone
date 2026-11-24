import { prisma } from '../src/config/prisma.js'
import { pruneImages } from '../src/services/images.js'

const apply = process.argv.includes('--apply')
try {
  const ids = await pruneImages({ apply })
  console.log(apply ? 'Đã dọn ảnh:' : 'Ảnh đủ điều kiện dọn:', ids.length)
  for (const id of ids) console.log(id)
} catch (error) {
  console.error('Dọn ảnh chưa hoàn tất:', error.code ?? error.name)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
