import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { authenticate, adminOnly } from '../middleware/auth.js'
import { catalogFacets, getProduct, listProducts, slugify, writeProduct } from '../services/catalog.js'
import { touchImages } from '../services/images.js'
import { HttpError, identifier, ok, paging, pageOf, sendPage } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'
import { brandWrite, categoryWrite, productPatch, productQuery, productWrite } from '../validators/catalog.js'

export const products = Router()
products.get('/', async (req, res) => sendPage(res, await listProducts(productQuery.parse(req.query))))
products.get('/:slug', async (req, res) => ok(res, await getProduct({ slug: identifier.parse(req.params.slug), isActive: true, category: { isActive: true } })))
products.post('/', authenticate, adminOnly, async (req, res) => ok(res, await writeProduct(null, productWrite.parse(req.body)), 201))
products.patch('/:id', authenticate, adminOnly, async (req, res) => ok(res, await writeProduct(identifier.parse(req.params.id), productPatch.parse(req.body))))
products.delete('/:id', authenticate, adminOnly, async (req, res) => {
  await prisma.product.update({ where: { id: identifier.parse(req.params.id), archived: false }, data: { isActive: false } })
  return ok(res, null)
})

function taxonomy(modelName, relationKey, schema) {
  const router = Router()
  const model = prisma[modelName]
  router.get('/', async (req, res) => sendPage(res, await pageOf(model, {
    ...paging.parse(req.query),
    ...(modelName === 'category' && {
      where: { isActive: true },
      include: { _count: { select: { products: { where: { isActive: true } } } } },
    }),
    ...(modelName === 'brand' && { include: { _count: { select: { products: { where: { isActive: true, category: { isActive: true } } } } } } }),
    orderBy: [...(modelName === 'category' ? [{ sortOrder: 'asc' }] : []), { name: 'asc' }, { id: 'asc' }],
  })))
  router.post('/', authenticate, adminOnly, async (req, res) => {
    const body = schema.parse(req.body)
    const imageUrl = body.imageUrl ?? body.logoUrl
    return ok(res, await serializable(async tx => {
      if (imageUrl) await touchImages(tx, [{ imageUrl }])
      return tx[modelName].create({ data: { ...body, slug: slugify(body.name) } })
    }), 201)
  })
  router.patch('/:id', authenticate, adminOnly, async (req, res) => {
    const data = schema.partial().refine(value => Object.keys(value).length).parse(req.body)
    const id = identifier.parse(req.params.id)
    return ok(res, await serializable(async tx => {
      const field = modelName === 'category' ? 'imageUrl' : 'logoUrl'
      if (field in data) {
        const old = await tx[modelName].findUniqueOrThrow({ where: { id }, select: { [field]: true } })
        await touchImages(tx, [old[field], data[field]].filter(Boolean).map(imageUrl => ({ imageUrl })))
      }
      return tx[modelName].update({ where: { id }, data })
    }))
  })
  router.delete('/:id', authenticate, adminOnly, async (req, res) => {
    const id = identifier.parse(req.params.id)
    await serializable(async tx => {
      const product = await tx.product.findFirst({ where: { [relationKey]: id }, select: { id: true } })
      if (product) throw new HttpError(409, 'Vẫn có sản phẩm tham chiếu đến mục này.')
      const field = modelName === 'category' ? 'imageUrl' : 'logoUrl'
      const entry = await tx[modelName].findUniqueOrThrow({ where: { id }, select: { [field]: true } })
      if (entry[field]) await touchImages(tx, [{ imageUrl: entry[field] }])
      await tx[modelName].delete({ where: { id } })
    })
    return ok(res, null)
  })
  return router
}

export const categories = taxonomy('category', 'categoryId', categoryWrite)
categories.get('/:slug/facets', async (req, res) => ok(res, await catalogFacets(identifier.parse(req.params.slug))))
export const adminCategories = Router()
adminCategories.get('/', async (req, res) => sendPage(res, await pageOf(prisma.category, {
  ...paging.parse(req.query), orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
})))
export const brands = taxonomy('brand', 'brandId', brandWrite)

export const adminProducts = Router()
adminProducts.get('/', async (req, res) => sendPage(res, await listProducts(productQuery.parse(req.query), true)))
adminProducts.get('/:id', async (req, res) => ok(res, await getProduct({ id: identifier.parse(req.params.id) }, true)))
