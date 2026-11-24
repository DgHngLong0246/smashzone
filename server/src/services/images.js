import { v2 as cloudinary } from 'cloudinary'
import { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'
import { HttpError } from '../utils/http.js'
import { serializable } from '../utils/transaction.js'

export function imageProvider() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) throw new HttpError(503, 'Cloudinary chưa được cấu hình.')
  cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true })
  return cloudinary
}

export async function touchImages(tx, images) {
  const ids = images.flatMap(image => {
    const embedded = /^https:\/\/res\.cloudinary\.com\/[^\s?#]+\/(smashzone\/products\/[a-z\d_-]+)\.[a-z\d]+(?:\?.*)?$/i.exec(image.imageUrl)?.[1]
    return [image.publicId, embedded].filter(Boolean)
  })
  const urls = images.map(image => image.imageUrl)
  if (!urls.length) return
  const assets = await tx.$queryRaw`
    SELECT * FROM "UploadedImage"
    WHERE "imageUrl" IN (${Prisma.join(urls)}) ${ids.length ? Prisma.sql`OR "publicId" IN (${Prisma.join(ids)})` : Prisma.empty}
    ORDER BY "publicId" FOR UPDATE
  `
  for (const asset of assets) {
    const provided = images.find(image => image.publicId === asset.publicId)
    if (asset.deleting || asset.deletedAt || (provided && provided.imageUrl !== asset.imageUrl)) {
      throw new HttpError(409, 'Ảnh đã bị gỡ hoặc mã ảnh không khớp. Vui lòng chọn ảnh khác.')
    }
  }
  await tx.uploadedImage.updateMany({ where: { publicId: { in: assets.map(asset => asset.publicId) } }, data: { touchedAt: new Date() } })
}

export async function pruneImages({ apply = false, now = new Date() } = {}) {
  const cloud = apply ? imageProvider() : null
  const cutoff = new Date(now.valueOf() - 48 * 3_600_000)
  const candidates = await prisma.$queryRaw`
    SELECT a."publicId" FROM "UploadedImage" a
    WHERE a."deletedAt" IS NULL AND a."touchedAt" < ${cutoff}
    AND NOT EXISTS (SELECT 1 FROM "ProductImage" p WHERE p."publicId" = a."publicId" OR p."imageUrl" = a."imageUrl"
      OR strpos(p."imageUrl", '/' || a."publicId" || '.') > 0)
    AND NOT EXISTS (SELECT 1 FROM "Category" c WHERE c."imageUrl" = a."imageUrl" OR strpos(c."imageUrl", '/' || a."publicId" || '.') > 0)
    AND NOT EXISTS (SELECT 1 FROM "Brand" b WHERE b."logoUrl" = a."imageUrl" OR strpos(b."logoUrl", '/' || a."publicId" || '.') > 0)
    AND NOT EXISTS (SELECT 1 FROM "Banner" b WHERE b."imageUrl" = a."imageUrl" OR strpos(b."imageUrl", '/' || a."publicId" || '.') > 0)
    ORDER BY a."touchedAt", a."publicId" LIMIT 100
  `
  const eligible = []
  for (const candidate of candidates) {
    const asset = await serializable(async tx => {
      const [row] = await tx.$queryRaw`SELECT * FROM "UploadedImage" WHERE "publicId" = ${candidate.publicId} FOR UPDATE`
      if (!row || row.deletedAt || row.touchedAt >= cutoff) return null
      const reference = [{ equals: row.imageUrl }, { contains: '/' + row.publicId + '.' }]
      const [product, category, brand, banner] = await Promise.all([
        tx.productImage.findFirst({ where: { OR: [{ publicId: row.publicId }, ...reference.map(imageUrl => ({ imageUrl }))] }, select: { id: true } }),
        tx.category.findFirst({ where: { OR: reference.map(imageUrl => ({ imageUrl })) }, select: { id: true } }),
        tx.brand.findFirst({ where: { OR: reference.map(logoUrl => ({ logoUrl })) }, select: { id: true } }),
        tx.banner.findFirst({ where: { OR: reference.map(imageUrl => ({ imageUrl })) }, select: { id: true } }),
      ])
      if (product || category || brand || banner) return null
      if (apply) await tx.uploadedImage.update({ where: { publicId: row.publicId }, data: { deleting: true } })
      return row
    })
    if (!asset) continue
    eligible.push(asset.publicId)
    if (!apply) continue
    const result = await cloud.uploader.destroy(asset.publicId, { resource_type: 'image', invalidate: true })
    if (!['ok', 'not found'].includes(result.result)) throw new Error('Cloudinary did not confirm removal')
    await prisma.uploadedImage.update({ where: { publicId: asset.publicId }, data: { deleting: false, deletedAt: now } })
  }
  return eligible
}
