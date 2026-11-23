import bcrypt from 'bcrypt'
import { Role } from '@prisma/client'
import { prisma } from '../src/config/prisma.js'

async function createAdmin() {
  const name = process.env.ADMIN_NAME?.trim()
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD ?? ''

  if (!name || name.length < 2 || name.length > 100) {
    throw new Error('ADMIN_NAME phải có từ 2 đến 100 ký tự.')
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL phải là địa chỉ email hợp lệ.')
  }
  if ([...password].length < 12 || Buffer.byteLength(password, 'utf8') > 72 || !password.trim()) {
    throw new Error('ADMIN_PASSWORD cần ít nhất 12 ký tự và tối đa 72 byte UTF-8.')
  }

  const passwordHash = await bcrypt.hash(password, 12)
  try {
    await prisma.user.create({
      data: { name, email, passwordHash, role: Role.ADMIN },
      select: { id: true },
    })
  } catch (error) {
    if (error.code === 'P2002') throw new Error('Email đã tồn tại. Tài khoản hiện có được giữ nguyên.')
    throw error
  }
  console.log('Đã tạo tài khoản quản trị.')
}

try {
  await createAdmin()
} catch (error) {
  // Prisma diagnostics can include connection details. Report only the error code.
  console.error(error.code || error.name !== 'Error'
    ? `Không thể tạo tài khoản quản trị (${error.code || error.name}). Kiểm tra DATABASE_URL và migration.`
    : error.message)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
