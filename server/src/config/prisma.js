import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient({ omit: { order: { idempotencyKey: true, requestHash: true, transferConfirmedBy: true } } })
