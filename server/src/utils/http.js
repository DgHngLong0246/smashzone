import { z } from 'zod'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function ok(res, data, status = 200, meta) {
  return res.status(status).json({ success: true, data, ...(meta && { meta }) })
}

export const identifier = z.string().trim().min(1).max(120)
export const search = z.string().trim().max(150).optional()
export const paging = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export async function pageOf(model, { page, limit, ...query }) {
  const [items, total] = await Promise.all([
    model.findMany({ ...query, skip: (page - 1) * limit, take: limit }),
    model.count({ where: query.where }),
  ])
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } }
}

export function sendPage(res, { items, meta }) {
  return ok(res, items, 200, meta)
}
