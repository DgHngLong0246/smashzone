import { z } from 'zod'
import { identifier, paging, search } from '../utils/http.js'
import { phone } from './auth.js'

export const quantity = z.number().int().min(1).max(99)
export const cartLine = z.strictObject({ productId: identifier, variantId: identifier.nullable().optional(), quantity })
export const cartEdit = z.strictObject({ quantity })
export const cartMerge = z.strictObject({ items: z.array(cartLine).max(50), mergeId: z.uuid().optional() })
export const shippingFields = {
  recipientName: z.string().trim().min(2).max(100), phone,
  shippingAddress: z.string().trim().min(5).max(200),
  province: z.string().trim().min(2).max(100),
}
export const couponCodeValue = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,32}$/)
export const stringingSelections = z.array(z.strictObject({
  itemId: identifier, type: z.string().trim().min(1).max(90), tension: z.number().int().min(10).max(50),
})).max(50).refine(items => new Set(items.map(item => item.itemId)).size === items.length).default([])
export const checkoutItemIds = z.array(identifier).min(1).max(50).refine(ids => new Set(ids).size === ids.length)
export const checkoutQuantity = quantity.optional()
const paymentMethod = z.enum(['COD', 'VNPAY', 'VIETQR'])
export const checkout = z.strictObject({
  ...shippingFields,
  ward: z.string().trim().min(2).max(100).optional(),
  note: z.string().trim().max(500).nullable().optional(),
  couponCode: couponCodeValue.optional(),
  stringing: stringingSelections,
  paymentMethod: paymentMethod.default('COD'),
  idempotencyKey: z.uuid(),
  itemIds: checkoutItemIds.optional(),
  buyQuantity: checkoutQuantity,
  expected: z.strictObject({
    total: z.number().nonnegative().max(999999999999.99),
    items: z.array(z.strictObject({ id: identifier, quantity, stock: z.number().int().nonnegative().optional(), unitPrice: z.number().nonnegative() }))
      .min(1).max(50).refine(items => new Set(items.map(item => item.id)).size === items.length),
  }).optional(),
})
export const orderStatus = z.enum(['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED'])
export const paymentStatus = z.enum(['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'])
const date = z.iso.date().transform(value => new Date(value + 'T00:00:00+07:00'))
export const orderFilters = paging.extend({
  status: orderStatus.optional(), q: search, paymentMethod: paymentMethod.optional(),
  paymentStatus: paymentStatus.optional(), from: date.optional(), to: date.optional(),
}).refine(values => !values.from || !values.to || values.from <= values.to, { path: ['to'], message: 'Ngày kết thúc phải từ ngày bắt đầu.' })
export const statusWrite = z.strictObject({ status: orderStatus })
