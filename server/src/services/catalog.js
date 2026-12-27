import { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'
import { HttpError, pageOf } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { categoryFields, priceRanges } from '../../../shared/catalog-fields.mjs'
import { availableBundles, bundleParts, bundleStock, componentSnapshot, validateParts } from './inventory.js'
import { touchImages } from './images.js'

function slugText(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function slugify(name) {
  const slug = slugText(name).slice(0, 110).replace(/-$/, '')
  if (!slug) throw new HttpError(400, 'Tên cần có chữ cái hoặc chữ số dùng được trong đường dẫn.')
  return slug
}

export const productInclude = { category: true, brand: true, bundleParts, images: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }
export const publicInclude = { ...productInclude, images: { orderBy: productInclude.images.orderBy, select: { id: true, imageUrl: true } },
  variants: { where: { isActive: true }, orderBy: { sku: 'asc' } }, _count: { select: { variants: true } } }
export const publicListInclude = { ...publicInclude, images: { ...publicInclude.images, take: 1 } }
const adminInclude = { ...productInclude, variants: { orderBy: { sku: 'asc' } }, _count: { select: { variants: true } } }
export async function availableInventory() {
  return {
    OR: [
      { isBundle: false, variants: { none: {} }, stock: { gt: 0 } },
      { isBundle: false, variants: { some: { isActive: true, stock: { gt: 0 } } } },
      { id: { in: await availableBundles() } },
    ],
  }
}

export async function catalogFacets(slug) {
  const category = await prisma.category.findUniqueOrThrow({ where: { slug, isActive: true } })
  const fields = Object.entries(categoryFields[category.slug] ?? {})
  if (!fields.length) return []
  const products = await prisma.product.findMany({
    where: { categoryId: category.id, isActive: true },
    select: { specifications: true, variants: { where: { isActive: true }, select: { options: true } } },
  })
  return fields.flatMap(([key, [label, scope]]) => {
    const values = [...new Set(products.flatMap(product => scope === 'variant'
      ? [product.specifications?.[label], ...product.variants.map(variant => variant.options?.[label])]
      : [product.specifications?.[label]]).filter(value => typeof value === 'string' && value.trim()))]
    return values.length ? [{ key, label, values: values.sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })) }] : []
  })
}

async function attributeFilter(category, input) {
  if (!input) return []
  const record = category && await prisma.category.findFirst({ where: { isActive: true, OR: [{ slug: category }, { id: category }] } })
  const fields = categoryFields[record?.slug] ?? {}
  const specs = []
  const variant = []
  const groups = new Map()
  for (const [key, value] of new URLSearchParams(input)) {
    if (!Object.hasOwn(fields, key) || !value.trim() || value.length > 240) throw new HttpError(400, 'Bộ lọc thông số không hợp lệ.')
    if (!groups.has(key)) groups.set(key, new Set())
    groups.get(key).add(value)
  }
  for (const [key, values] of groups) {
    const [label, scope] = fields[key]
    const match = field => ({ OR: [...values].map(value => ({ [field]: { path: [label], equals: value } })) })
    const productValue = match('specifications')
    if (scope === 'variant') variant.push({ productValue, options: match('options') })
    else specs.push(productValue)
  }
  if (variant.length) {
    const combinations = Array.from({ length: 2 ** variant.length }, (_, mask) => {
      const fromVariant = variant.filter((_, index) => mask & (1 << index)).map(entry => entry.options)
      const fromProduct = variant.filter((_, index) => !(mask & (1 << index))).map(entry => entry.productValue)
      return { AND: [...fromProduct, ...(fromVariant.length
        ? [{ variants: { some: { isActive: true, AND: fromVariant } } }] : [])] }
    })
    specs.push({ OR: combinations })
  }
  return specs
}

export function presentProduct(product) {
  const { _count, variants, bundleParts: parts, ...fields } = product
  return {
    ...fields,
    stock: product.isBundle ? bundleStock(product)
      : _count.variants ? variants.filter(variant => variant.isActive).reduce((sum, variant) => sum + variant.stock, 0) : product.stock,
    hasVariants: _count.variants > 0, variants,
    ...(product.isBundle && { components: parts.map(part => componentSnapshot(part)) }),
  }
}

export async function getProduct(where, admin = false) {
  const item = await prisma.product.findUniqueOrThrow({ where, include: admin ? adminInclude : publicInclude })
  return presentProduct(item)
}

const bestSellerCache = new Map()

export function bestSellers(period) {
  const cached = bestSellerCache.get(period)
  if (cached && cached.expiresAt > Date.now()) return cached.result
  const result = loadBestSellers(period).catch(error => {
    if (bestSellerCache.get(period)?.result === result) bestSellerCache.delete(period)
    throw error
  })
  bestSellerCache.set(period, { result, expiresAt: Date.now() + 60_000 })
  return result
}

async function loadBestSellers(period) {
  const visible = { isActive: true, category: { isActive: true } }
  const start = period === 'all' ? undefined : new Date(Date.now() - Number(period) * 86400000)
  const ranked = await prisma.orderItem.groupBy({
    by: ['productId'], where: { product: visible, order: { status: 'DELIVERED', paymentStatus: 'PAID',
      ...(start && { deliveredAt: { gte: start } }) } },
    _sum: { quantity: true }, orderBy: [{ _sum: { quantity: 'desc' } }, { productId: 'asc' }], take: 4,
  })
  if (!ranked.length) return []
  const products = await prisma.product.findMany({
    where: { ...visible, id: { in: ranked.map(item => item.productId) } }, include: publicListInclude,
  })
  const byId = new Map(products.map(product => [product.id, product]))
  return ranked.flatMap(item => byId.has(item.productId) ? [presentProduct(byId.get(item.productId))] : [])
}

export async function listProducts(filters, admin = false) {
  const { q, category, brand, brands, prices, min, max, stock, sort, visibility, page, limit, promo, attrs, bundle } = filters
  const slugQuery = q && slugText(q)
  const normalizedMatch = Prisma.sql`EXISTS (
      SELECT 1 FROM unnest(ARRAY[p.name, p."modelCode", b.name]) AS terms(term)
      WHERE strpos(trim(BOTH '-' FROM regexp_replace(
        replace(regexp_replace(lower(normalize(term, NFD)), U&'[\\0300-\\036f]', '', 'g'), 'đ', 'd'),
        '[^a-z0-9]+', '-', 'g')), ${slugQuery}) > 0
    )`
  // Keep broad keyword matches inside PostgreSQL. Only fetch relations for this page.
  if (slugQuery && !admin && sort === 'newest' && ![category, brand, brands, prices, stock, promo, attrs, bundle].some(Boolean)
    && min === undefined && max === undefined && !/[%_\\]/.test(q)) {
    const pattern = '%' + q + '%'
    const offset = (page - 1) * limit
    const [{ total, ids }] = await prisma.$queryRaw`
      SELECT count(*)::int AS total,
        (array_agg(p.id ORDER BY p."createdAt" DESC, p.id))[${offset + 1}:${offset + limit}] AS ids
      FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
      LEFT JOIN "Brand" b ON b.id = p."brandId"
      WHERE p."isActive" AND NOT p.archived AND c."isActive" AND (
        p.name ILIKE ${pattern} OR p."modelCode" ILIKE ${pattern}
        OR EXISTS (SELECT 1 FROM "ProductVariant" v WHERE v."productId" = p.id AND v."isActive" AND v.sku ILIKE ${pattern})
        OR (b.id IS NOT NULL AND ${normalizedMatch})
      )`
    const items = ids?.length ? await prisma.product.findMany({
      where: { id: { in: ids }, archived: false, isActive: true, category: { isActive: true } },
      include: publicListInclude, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    }) : []
    return { items: items.map(presentProduct), meta: { page, limit, total, pages: Math.ceil(total / limit) } }
  }
  const searchMatches = slugQuery ? await prisma.$queryRaw`
    SELECT p.id FROM "Product" p JOIN "Brand" b ON b.id = p."brandId"
    WHERE ${normalizedMatch}
  ` : []
  const visible = admin && visibility === 'all' ? {} : { isActive: !admin || visibility === 'active' }
  const availability = stock ? await availableInventory() : null
  const where = {
    ...visible,
    archived: false,
    ...(q && { OR: [
      { name: { contains: q, mode: 'insensitive' } },
      { modelCode: { contains: q, mode: 'insensitive' } },
      { variants: { some: { isActive: true, sku: { contains: q, mode: 'insensitive' } } } },
      ...(searchMatches.length ? [{ id: { in: searchMatches.map(item => item.id) } }] : []),
    ] }),
    ...((category || !admin) && { category: { ...(!admin && { isActive: true }), ...(category && { OR: [{ id: category }, { slug: category }] }) } }),
    ...((brand || brands) && { brand: { OR: (brands?.split(',') ?? [brand]).flatMap(value => [{ id: value }, { slug: value }]) } }),
    ...((min !== undefined || max !== undefined) && { price: { gte: min, lte: max } }),
    ...(promo && { originalPrice: { gt: prisma.product.fields.price } }),
    ...(bundle && { isBundle: true }),
    AND: [...await attributeFilter(category, attrs), ...(prices ? [{ OR: prices.split(',').map(index => {
      const { min: gte, max: lte } = priceRanges[index]
      return { price: { gte, lte } }
    }) }] : []), ...(availability ? [stock === 'available' ? availability : { NOT: availability }] : [])],
  }
  const orderBy = {
    newest: { createdAt: 'desc' }, popular: { soldCount: 'desc' },
    'price-asc': { price: 'asc' }, 'price-desc': { price: 'desc' },
  }
  const result = await pageOf(prisma.product, {
    page, limit, where, include: admin ? adminInclude : publicListInclude, orderBy: [orderBy[sort], { id: 'asc' }],
  })
  return { ...result, items: result.items.map(presentProduct) }
}

export function writeProduct(id, body) {
  const { variants, images, specifications, stringing, components, stock, ...fields } = body
  return serializable(async tx => {
    const old = id ? await tx.product.findUniqueOrThrow({ where: { id }, include: { variants: true } }) : null
    const category = await tx.category.findUniqueOrThrow({ where: { id: fields.categoryId ?? old.categoryId }, select: { slug: true } })
    const isBundle = old ? old.isBundle : Boolean(components)
    if ((components && !isBundle) || (isBundle && (stock || variants?.length || stringing))) {
      throw new HttpError(400, 'Combo dùng tồn của thành phần và giá chung; loại sản phẩm không đổi sau khi tạo.')
    }
    if (components) await validateParts(tx, id, components)
    if (stringing && category.slug !== 'vot-cau-long') throw new HttpError(400, 'Dịch vụ căng dây chỉ áp dụng cho vợt.')
    const hasVariants = old ? old.variants.length > 0 : Boolean(variants?.length)
    if (old?.archived) throw new HttpError(409, 'Sản phẩm đã được lưu trữ.')
    const price = fields.price === undefined ? old?.price : fields.price
    const isActive = fields.isActive ?? old?.isActive ?? true
    if (price == null && isActive) throw new HttpError(400, 'Nhập giá trước khi đăng bán.')
    const original = fields.originalPrice === undefined ? old?.originalPrice : fields.originalPrice
    if (original != null && (price == null || new Prisma.Decimal(original).lt(price))) {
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
      ...(!old && { isBundle }),
      ...(fields.name && { slug: old?.slug ?? slugify(fields.name) }),
      ...(stock !== undefined && { stock }),
      ...(specifications !== undefined && { specifications: specifications ?? Prisma.DbNull }),
      ...(stringing !== undefined && { stringing: stringing ?? Prisma.DbNull }),
      ...(category.slug !== 'vot-cau-long' && old?.stringing && { stringing: Prisma.DbNull }),
    }
    const product = old
      ? await tx.product.update({ where: { id }, data })
      : await tx.product.create({ data })
    if (components) {
      await tx.bundlePart.deleteMany({ where: { bundleId: product.id } })
      await tx.bundlePart.createMany({ data: components.map(part => ({ ...part, bundleId: product.id })) })
    }
    if (variants) {
      const ids = variants.flatMap(variant => variant.id ? [variant.id] : [])
      await tx.productVariant.updateMany({ where: { productId: product.id, id: { notIn: ids } }, data: { isActive: false } })
      for (const { id: variantId, ...variant } of variants) {
        if (variantId) await tx.productVariant.update({ where: { id: variantId }, data: variant })
        else await tx.productVariant.create({ data: { ...variant, productId: product.id } })
      }
    }
    if (images) {
      const oldImages = await tx.productImage.findMany({ where: { productId: product.id }, select: { publicId: true, imageUrl: true } })
      await touchImages(tx, [...oldImages.filter(oldImage => !images.some(image => image.imageUrl === oldImage.imageUrl)), ...images])
      await tx.productImage.deleteMany({ where: { productId: product.id } })
      await tx.productImage.createMany({ data: images.map((entry, sortOrder) => ({ ...entry, sortOrder, productId: product.id })) })
    }
    const result = await tx.product.findUniqueOrThrow({ where: { id: product.id }, include: adminInclude })
    return presentProduct(result)
  })
}
