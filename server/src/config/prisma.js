import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient({
  omit: { orderItem: { pricing: true }, order: { guestHash: true, idempotencyKey: true, requestHash: true, transferConfirmedBy: true, confirmedBy: true } },
})
