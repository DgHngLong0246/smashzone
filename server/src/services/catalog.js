import { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'
import { HttpError, pageOf } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'

function slugText(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function slugify(name) {
  const slug = slugText(name).slice(0, 110).replace(/-$/, '')
  if (!slug) throw new HttpError(400, 'Tên cần có chữ cái hoặc chữ số dùng được trong đường dẫn.')
  return slug
}

export const productInclude = { category: true, brand: true, images: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }
const publicInclude = { ...productInclude, variants: { where: { isActive: true }, orderBy: { sku: 'asc' } }, _count: { select: { variants: true } } }
const adminInclude = { ...productInclude, variants: { orderBy: { sku: 'asc' } }, _count: { select: { variants: true } } }

export function presentProduct(product) {
  const { _count, variants, ...fields } = product
  return {
    ...fields,
    stock: _count.variants ? variants.filter(variant => variant.isActive).reduce((sum, variant) => sum + variant.stock, 0) : product.stock,
    hasVariants: _count.variants > 0, variants,
  }
}

export async function getProduct(where, admin = false) {
  const item = await prisma.product.findUniqueOrThrow({ where, include: admin ? adminInclude : publicInclude })
  return presentProduct(item)
}

export async function listProducts(filters, admin = false) {
  const { q, category, brand, min, max, stock, sort, visibility, page, limit } = filters
  const slugQuery = q && slugText(q)
  const visible = admin && visibility === 'all' ? {} : { isActive: !admin || visibility === 'active' }
  const available = {
    OR: [
      { variants: { none: {} }, stock: { gt: 0 } },
      { variants: { some: { isActive: true, stock: { gt: 0 } } } },
    ],
  }
  const where = {
    ...visible,
    ...(q && { OR: [
      { name: { contains: q, mode: 'insensitive' } },
      ...(slugQuery ? [{ slug: { contains: slugQuery } }] : []),
    ] }),
    ...(category && { category: { OR: [{ id: category }, { slug: category }] } }),
    ...(brand && { brand: { OR: [{ id: brand }, { slug: brand }] } }),
    ...((min !== undefined || max !== undefined) && { price: { gte: min, lte: max } }),
    ...(stock && { AND: [stock === 'available' ? available : { NOT: available }] }),
  }
  const orderBy = {
    newest: { createdAt: 'desc' }, popular: { soldCount: 'desc' },
    'price-asc': { price: 'asc' }, 'price-desc': { price: 'desc' },
  }
  const result = await pageOf(prisma.product, {
    page, limit, where, include: admin ? adminInclude : publicInclude, orderBy: [orderBy[sort], { id: 'asc' }],
  })
  return { ...result, items: result.items.map(presentProduct) }
}

export function writeProduct(id, body) {
  const { variants, images, specifications, stock, ...fields } = body
  return serializable(async tx => {
    const old = id ? await tx.product.findUniqueOrThrow({ where: { id }, include: { variants: true } }) : null
    const hasVariants = old ? old.variants.length > 0 : Boolean(variants?.length)
    const price = fields.price ?? old?.price
    const original = fields.originalPrice === undefined ? old?.originalPrice : fields.originalPrice
    if (original != null && new Prisma.Decimal(original).lt(price)) {
      throw new HttpError(400, 'Giá gốc phải lớn hơn hoặc bằng giá bán.')
    }
    if (hasVariants && stock) throw new HttpError(400, 'Tồn kho được nhập theo từng biến thể.')
    if (old && variants?.length && !hasVariants) {
      throw new HttpError(409, 'Sản phẩm đang dùng tồn kho chung. Hãy tạo sản phẩm mới để quản lý tồn theo biến thể.')
    }
    if (variants) {
      const ids = variants.flatMap(variant => variant.id ? [variant.id] : [])
      if (new Set(ids).size !== ids.length || new Set(variants.map(variant => variant.sku)).size !== variants.length) {
        throw new HttpError(400, 'Danh sách biến thể chứa ID hoặc SKU trùng.')
      }
      if (ids.some(variantId => !old?.variants.some(variant => variant.id === variantId))) {
        throw new HttpError(400, 'Biến thể không thuộc sản phẩm.')
      }
    }

    const data = {
      ...fields,
      ...(fields.name && { slug: old?.slug ?? slugify(fields.name) }),
      ...(stock !== undefined && { stock }),
      ...(specifications !== undefined && { specifications: specifications ?? Prisma.DbNull }),
    }
    const product = old
      ? await tx.product.update({ where: { id }, data })
      : await tx.product.create({ data })
    if (variants) {
      const ids = variants.flatMap(variant => variant.id ? [variant.id] : [])
      await tx.productVariant.updateMany({ where: { productId: product.id, id: { notIn: ids } }, data: { isActive: false } })
      for (const { id: variantId, ...variant } of variants) {
        if (variantId) await tx.productVariant.update({ where: { id: variantId }, data: variant })
        else await tx.productVariant.create({ data: { ...variant, productId: product.id } })
      }
    }
    if (images) {
      await tx.productImage.deleteMany({ where: { productId: product.id } })
      await tx.productImage.createMany({ data: images.map((entry, sortOrder) => ({ ...entry, sortOrder, productId: product.id })) })
    }
    const result = await tx.product.findUniqueOrThrow({ where: { id: product.id }, include: adminInclude })
    return presentProduct(result)
  })
}
