import { existsSync } from 'node:fs'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'

export function vietqrImage() {
  const url = process.env.VIETQR_IMAGE_URL?.trim()
  if (url) return url.startsWith('https://') && URL.canParse(url) ? url : null
  return existsSync(new URL('../../../client/public/images/vietqr.png', import.meta.url)) ? '/images/vietqr.png' : null
}

export async function confirmBankTransfer(id, reference, adminId) {
  try {
    return await serializable(async tx => {
      const order = await tx.order.findUniqueOrThrow({ where: { id, paymentMethod: 'VIETQR' } })
      if (order.paymentStatus === 'PAID' && order.transferReference === reference) return
      const updated = await tx.order.updateMany({
        where: { id, paymentMethod: 'VIETQR', status: { in: ['PENDING', 'CONFIRMED'] }, paymentStatus: 'PENDING' },
        data: { paymentStatus: 'PAID', transferReference: reference, transferConfirmedAt: new Date(), transferConfirmedBy: adminId },
      })
      if (!updated.count) throw new HttpError(409, 'Đơn không còn chờ đối soát chuyển khoản.')
    })
  } catch (error) {
    if (error.code === 'P2002') throw new HttpError(409, 'Mã giao dịch ngân hàng đã được dùng cho một đơn khác.')
    throw error
  }
}
