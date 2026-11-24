import { prisma } from '../config/prisma.js'
import { HttpError } from '../utils/http.js'

const componentStockFields = {
  id: true, name: true, stock: true, isActive: true, isBundle: true,
  category: { select: { isActive: true } }, _count: { select: { variants: true } },
}
export const bundleParts = {
  orderBy: { id: 'asc' },
  include: { product: { select: componentStockFields }, variant: { select: { id: true, sku: true, stock: true, isActive: true, options: true } } },
}

export function simpleStock(product, variant, variantId) {
  if (!product.isActive || !product.category.isActive) return 0
  if (product._count.variants) return variant?.isActive ? variant.stock : 0
  return variantId ? 0 : product.stock
}

export function bundleStock(product) {
  if (!product.bundleParts?.length) return 0
  return Math.min(...product.bundleParts.map(part => Math.floor(simpleStock(part.product, part.variant, part.variantId) / part.quantity)))
}

export function componentSnapshot(part, multiplier = 1) {
  const options = Object.entries(part.variant?.options ?? {}).map(([label, value]) => label + ' ' + value)
  return {
    productId: part.productId, variantId: part.variantId, quantity: part.quantity * multiplier,
    label: [part.product.name, ...options, part.variant?.sku].filter(Boolean).join(' · '),
  }
}

export async function availableBundles(db = prisma) {
  return (await db.$queryRaw`
    SELECT b.id
    FROM "Product" b
    JOIN "BundlePart" i ON i."bundleId" = b.id
    JOIN "Product" p ON p.id = i."productId"
    JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "ProductVariant" v ON v.id = i."variantId" AND v."productId" = p.id
    WHERE b."isBundle"
    GROUP BY b.id
    HAVING bool_and(p."isActive" AND c."isActive" AND (
      CASE WHEN i."variantId" IS NOT NULL THEN COALESCE(v."isActive" AND v.stock >= i.quantity, false)
      ELSE p.stock >= i.quantity AND NOT EXISTS (SELECT 1 FROM "ProductVariant" single WHERE single."productId" = p.id) END
    ))
  `).map(row => row.id)
}

export async function validateParts(tx, bundleId, parts) {
  const keys = parts.map(part => part.productId + ':' + (part.variantId ?? ''))
  if (new Set(keys).size !== keys.length) throw new HttpError(400, 'Thành phần combo bị trùng.')
  const products = await tx.product.findMany({
    where: { id: { in: parts.map(part => part.productId) } },
    select: { id: true, isBundle: true, variants: { select: { id: true } } },
  })
  for (const part of parts) {
    const product = products.find(item => item.id === part.productId)
    if (!product || product.id === bundleId || product.isBundle
        || (product.variants.length ? !product.variants.some(variant => variant.id === part.variantId) : Boolean(part.variantId))) {
      throw new HttpError(400, 'Thành phần không tồn tại, thiếu SKU hợp lệ hoặc là một combo khác.')
    }
  }
}
