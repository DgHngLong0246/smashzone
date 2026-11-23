import { z } from 'zod'
import { identifier, paging, search } from '../utils/http.js'

const name = z.string().trim().min(2).max(150)
const description = z.string().trim().min(5).max(4000)
const stockCount = z.number().int().min(0).max(1_000_000)
const imageUrl = z.string().max(2048).refine(value => /^\/(?!\/)[a-z0-9_./-]+$/i.test(value) || /^https:\/\//i.test(value) && URL.canParse(value))
const price = z.number().positive().max(9999999999).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.0001)
const variant = z.strictObject({
  id: identifier.optional(), sku: z.string().trim().min(2).max(150),
  options: z.record(z.string().trim().min(1).max(50), z.string().trim().min(1).max(100)).refine(value => Object.keys(value).length > 0 && Object.keys(value).length <= 6),
  stock: stockCount, isActive: z.boolean().default(true),
})

export const productQuery = paging.extend({
  q: search, category: identifier.optional(), brand: identifier.optional(),
  min: z.coerce.number().min(0).max(9999999999).optional(),
  max: z.coerce.number().min(0).max(9999999999).optional(),
  stock: z.enum(['available', 'soldout']).optional(),
  sort: z.enum(['newest', 'popular', 'price-asc', 'price-desc']).default('newest'),
  visibility: z.enum(['active', 'inactive', 'all']).default('active'),
}).refine(value => value.min === undefined || value.max === undefined || value.min <= value.max,
  { path: ['max'], message: 'Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.' })

export const image = z.strictObject({
  imageUrl, publicId: z.string().trim().min(1).max(240).nullable().optional(),
})

export const productWrite = z.strictObject({
  name, description, categoryId: identifier, brandId: identifier, price,
  originalPrice: price.nullable().optional(), stock: stockCount.optional(), isActive: z.boolean().optional(),
  specifications: z.record(z.string().max(80), z.string().max(240)).nullable().optional(),
  variants: z.array(variant).max(50).optional(),
  images: z.array(image).max(8).optional(),
})
export const productPatch = productWrite.partial().refine(value => Object.keys(value).length)
export const categoryWrite = z.strictObject({ name, description: z.string().trim().max(500).nullable().optional() })
export const brandWrite = z.strictObject({ name, logoUrl: imageUrl.nullable().optional() })
