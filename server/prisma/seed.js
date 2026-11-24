import { prisma } from '../src/config/prisma.js'
import { brands, categories, products } from './seed-data.js'

async function seed() {
  await prisma.$transaction(async tx => {
    const categoryIds = new Map()
    for (const [sortOrder, category] of categories.entries()) {
      const { id } = await tx.category.upsert({
        where: { slug: category.slug },
        create: { name: category.name, slug: category.slug, imageUrl: `/images/category-${category.imageIndex}.jpg`, sortOrder },
        update: {},
        select: { id: true },
      })
      categoryIds.set(category.slug, id)
    }

    const brandIds = new Map()
    for (const brand of brands) {
      const { id } = await tx.brand.upsert({
        where: { slug: brand.slug }, create: brand, update: {}, select: { id: true },
      })
      brandIds.set(brand.slug, id)
    }

    for (const product of products) {
      const { slug, name, brandSlug, categorySlug, price, originalPrice, stock, options } = product
      const category = categories.find(item => item.slug === categorySlug)
      const optionName = categorySlug === 'vot-cau-long' ? 'Trọng lượng' : 'Kích cỡ'
      const variants = options.map((value, index) => ({
        sku: `${slug}-${value.toLowerCase()}`,
        options: { [optionName]: value },
        stock: Math.floor(stock / options.length) + (index < stock % options.length ? 1 : 0),
      }))
      const images = [{ imageUrl: `/images/category-${category.imageIndex}.jpg`, sortOrder: 0 }]
      if (categorySlug === 'cau-long') images.push({ imageUrl: '/images/category-7.jpg', sortOrder: 1 })

      await tx.product.upsert({
        where: { slug },
        update: {},
        create: {
          slug, name, price, originalPrice: originalPrice || null,
          description: `${name} thuộc danh mục ${category.name.toLowerCase()}. Ảnh minh họa theo nhóm sản phẩm.`,
          specifications: { 'Bộ môn': 'Cầu lông' },
          categoryId: categoryIds.get(categorySlug),
          brandId: brandIds.get(brandSlug),
          stock: variants.length ? 0 : stock,
          variants: { create: variants },
          images: { create: images },
        },
      })
    }
  }, { timeout: 60_000 })
  console.log(`Đã chạy seed cho ${products.length} sản phẩm, ${categories.length} danh mục và ${brands.length} thương hiệu.`)
}

try {
  await seed()
} catch (error) {
  console.error(`Seed thất bại (${error.code || error.name}). Kiểm tra DATABASE_URL và migration.`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
