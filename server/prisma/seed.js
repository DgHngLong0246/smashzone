import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { Prisma } from '@prisma/client'
import { prisma } from '../src/config/prisma.js'
import { slugify } from '../src/services/catalog.js'
import { categories } from './seed-data.js'

const sectionNames = [
  'Vợt cầu lông', 'Giày cầu lông', 'Quần áo cầu lông', 'Túi và balo',
  'Quả cầu lông', 'Dây cước căng vợt', 'Quấn cán vợt', 'Phụ kiện cầu lông',
]
const knownBrands = [
  'Yonex', 'Li-Ning', 'Victor', 'Kumpoo', 'VNB', 'Mizuno', 'Victec',
  'Hải Yến', 'Vina Star', 'Phương Hương', 'Kizuna', 'Taro', 'T&T Pro',
]
const noReferences = {
  orderItems: { none: {} }, orderInventory: { none: {} },
  cartItems: { none: {} }, reviews: { none: {} }, wishlist: { none: {} },
  componentOf: { none: {} },
}

export async function seedCatalog() {
  const raw = await readFile(new URL('./catalog-products.txt', import.meta.url), 'utf8')
  const sections = raw.trim().split(/^\[/m).filter(Boolean)
  const products = sections.flatMap((section, index) =>
    section.trim().split(/\r?\n/).slice(1).map(line => {
      const [name, amount, feature] = line.split(' | ')
      return { name, price: amount === 'null' ? null : Number(amount), feature, index, key: slugify(name) }
    }))
  if (sections.length !== categories.length || products.length !== 72
    || products.filter(item => item.price === null).length !== 1
    || products.some(item => !item.name || (item.price !== null && (!Number.isInteger(item.price) || item.price <= 0)))) {
    throw new Error('Danh sách sản phẩm nhập không hợp lệ.')
  }

  return prisma.$transaction(async tx => {
    const categoryIds = []
    for (const [sortOrder, category] of categories.entries()) {
      const name = sectionNames[sortOrder]
      const imageUrl = '/images/category-' + category.imageIndex + '.jpg'
      const { id } = await tx.category.upsert({
        where: { slug: category.slug },
        create: { name, slug: category.slug, imageUrl, sortOrder },
        update: { name, sortOrder, isActive: true },
      })
      categoryIds.push(id)
    }

    const brands = [...knownBrands, 'Chưa cập nhật'].map(name => ({ name, slug: slugify(name) }))
    await tx.brand.createMany({ data: brands, skipDuplicates: true })
    const existingBrands = await tx.brand.findMany({
      where: { slug: { in: brands.map(brand => brand.slug) } }, select: { id: true, slug: true },
    })
    const brandIds = new Map(existingBrands.map(brand => [brand.slug, brand.id]))

    const keys = products.map(product => product.key)
    const existingProducts = await tx.product.findMany({
      where: { OR: [{ catalogKey: { in: keys } }, { slug: { in: keys } }] },
      select: { id: true, slug: true, name: true, isBundle: true, catalogKey: true },
    })
    const byKey = new Map(existingProducts.map(item => [item.catalogKey, item]))
    const bySlug = new Map(existingProducts.map(item => [item.slug, item]))
    const protectedIds = []
    const newProducts = []
    const reusedIds = []
    for (const { name, price, feature, index, key } of products) {
      const imported = byKey.get(key)
      if (imported) {
        protectedIds.push(imported.id)
        continue
      }

      const brand = knownBrands.find(value => (' ' + name.toLowerCase() + ' ').includes(' ' + value.toLowerCase() + ' '))
      const specs = {}
      if (feature) {
        if (index === 0) specs[feature === 'Người mới chơi' ? 'Trình độ' : feature === 'Phổ thông' ? 'Đặc điểm' : 'Lối chơi'] = feature
        if (index === 2) specs['Loại trang phục'] = feature
        if (index === 5) {
          specs['Đặc tính dây'] = feature
          if (name === 'Kizuna Z66') specs['Đường kính dây'] = '0,66 mm'
        }
      }
      const existing = bySlug.get(key)
      const data = {
        catalogKey: key, name, price, originalPrice: null, isActive: price !== null, archived: false,
        description: index === 2 || !feature ? name : name + ' — ' + feature,
        specifications: Object.keys(specs).length ? specs : Prisma.DbNull,
        categoryId: categoryIds[index], brandId: brandIds.get(slugify(brand ?? 'Chưa cập nhật')),
      }
      if (existing && existing.name === name && !existing.isBundle && !existing.catalogKey) {
        await tx.product.update({ where: { id: existing.id }, data })
        reusedIds.push(existing.id)
        protectedIds.push(existing.id)
      } else {
        newProducts.push({ ...data, slug: existing ? key + '-catalog' : key })
      }
    }
    if (reusedIds.length) {
      await tx.productImage.deleteMany({
        where: { productId: { in: reusedIds }, imageUrl: { startsWith: '/images/category-' } },
      })
    }
    if (newProducts.length) {
      const created = await tx.product.createManyAndReturn({ data: newProducts, select: { id: true } })
      protectedIds.push(...created.map(item => item.id))
    }

    const obsolete = { id: { notIn: protectedIds } }
    const archived = await tx.product.updateMany({ where: obsolete, data: { archived: true, isActive: false } })
    let deleted = 0
    // Delete unused bundles first so their component references can be released.
    for (const isBundle of [true, false]) {
      const candidates = await tx.product.findMany({
        where: { ...obsolete, isBundle, ...noReferences }, select: { id: true },
      })
      const ids = candidates.map(item => item.id)
      await tx.productVariant.deleteMany({ where: { productId: { in: ids } } })
      deleted += (await tx.product.deleteMany({ where: { id: { in: ids } } })).count
    }
    return { imported: protectedIds.length, deleted, archived: archived.count - deleted }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 15_000, timeout: 180_000 })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await seedCatalog()
    console.log(result)
    const { fillCatalog } = await import('./fill-catalog.js')
    await fillCatalog({ apply: true, seed: true })
  } catch (error) {
    console.error('Nhập danh mục thất bại:', error.code || error.name, error.meta?.error ?? error.message)
    process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}
