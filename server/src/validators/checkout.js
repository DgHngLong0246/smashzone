import { z } from 'zod'
import { identifier, paging } from '../utils/http.js'
import { phone } from './auth.js'

export const quantity = z.number().int().min(1).max(99)
export const cartLine = z.strictObject({ productId: identifier, variantId: identifier.nullable().optional(), quantity })
export const cartEdit = z.strictObject({ quantity })
export const cartMerge = z.strictObject({ items: z.array(cartLine).max(50), mergeId: z.uuid().optional() })
export const checkout = z.strictObject({
  recipientName: z.string().trim().min(2).max(100), phone,
  shippingAddress: z.string().trim().min(5).max(200),
  province: z.string().trim().min(2).max(100),
  note: z.string().trim().max(500).nullable().optional(),
  paymentMethod: z.enum(['COD']).default('COD'),
})
export const orderStatus = z.enum(['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED'])
export const orderFilters = paging.extend({ status: orderStatus.optional() })
export const statusWrite = z.strictObject({ status: orderStatus })
