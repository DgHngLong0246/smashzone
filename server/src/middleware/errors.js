import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { HttpError } from '../utils/http.js'

const databaseUnavailable = new Set(['P1000', 'P1001', 'P1002', 'P1003', 'P1011', 'P1012', 'P1017', 'P2024'])

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error)

  if (error instanceof z.ZodError) {
    return res.status(400).json({
      success: false, message: 'Dữ liệu không hợp lệ.',
      errors: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })),
    })
  }

  let status = 500
  let message = 'Máy chủ gặp lỗi.'
  if (error instanceof HttpError) {
    status = error.status
    message = error.message
  } else if (error.code === 'P2002' || error.code === 'P2003') {
    status = 409
    message = error.code === 'P2002' ? 'Dữ liệu bị trùng.' : 'Dữ liệu đang được sử dụng hoặc liên kết không hợp lệ.'
  } else if (error.code === 'P2025') {
    status = 404
    message = 'Không tìm thấy tài nguyên.'
  } else if (error instanceof Prisma.PrismaClientInitializationError || databaseUnavailable.has(error.errorCode ?? error.code)) {
    status = 503
    message = 'Chưa thể kết nối cơ sở dữ liệu.'
    console.error('Database unavailable:', error.errorCode || error.code || error.name)
  } else if (error.name === 'MulterError' || error.status === 413) {
    status = error.code === 'LIMIT_FILE_SIZE' || error.status === 413 ? 413 : 400
    message = 'Tệp tải lên hoặc kích thước yêu cầu không hợp lệ.'
  } else if (error.type === 'entity.parse.failed') {
    status = 400
    message = 'JSON không hợp lệ.'
  }
  if (status === 500) console.error('API error:', error.code || error.name)
  return res.status(status).json({ success: false, message })
}
