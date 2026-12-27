import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient({ omit: { order: { guestHash: true, idempotencyKey: true, requestHash: true, transferConfirmedBy: true } } })
