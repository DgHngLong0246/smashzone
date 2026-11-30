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

    const brandIds = new Map()
    for (const name of [...knownBrands, 'Chưa cập nhật']) {
      const slug = slugify(name)
      const brand = await tx.brand.upsert({ where: { slug }, create: { name, slug }, update: {} })
      brandIds.set(name, brand.id)
    }

    const protectedIds = []
    for (const { name, price, feature, index, key } of products) {
      const imported = await tx.product.findUnique({ where: { catalogKey: key }, select: { id: true } })
      if (imported) {
        protectedIds.push(imported.id)
        continue
      }

      const slug = slugify(name)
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
      const existing = await tx.product.findUnique({ where: { slug }, select: { id: true, name: true, isBundle: true, catalogKey: true } })
      const data = {
        catalogKey: key, name, price, originalPrice: null, isActive: price !== null, archived: false,
        description: index === 2 || !feature ? name : name + ' — ' + feature,
        specifications: Object.keys(specs).length ? specs : Prisma.DbNull,
        categoryId: categoryIds[index], brandId: brandIds.get(brand ?? 'Chưa cập nhật'),
      }
      if (existing && existing.name === name && !existing.isBundle && !existing.catalogKey) {
        await tx.productImage.deleteMany({
          where: { productId: existing.id, imageUrl: { startsWith: '/images/category-' } },
        })
        protectedIds.push((await tx.product.update({ where: { id: existing.id }, data })).id)
      } else {
        protectedIds.push((await tx.product.create({
          data: { ...data, slug: existing ? slug + '-catalog' : slug },
        })).id)
      }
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
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await seedCatalog()
    console.log(result)
  } catch (error) {
    console.error('Nhập danh mục thất bại:', error.code || error.message)
    process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}
