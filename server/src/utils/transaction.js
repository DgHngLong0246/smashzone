import { prisma } from '../config/prisma.js'
import { HttpError } from './http.js'

export async function serializable(work, additionalRetryCodes = []) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: 'Serializable', timeout: 30_000 })
    } catch (error) {
      if (error.code !== 'P2034' && !additionalRetryCodes.includes(error.code)) throw error
      if (attempt === 3) throw new HttpError(409, 'Dữ liệu vừa thay đổi. Vui lòng thử lại.')
    }
  }
}
