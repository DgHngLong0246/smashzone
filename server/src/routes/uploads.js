import { Router } from 'express'
import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'
import { HttpError, ok } from '../utils/http.js'

const router = Router()
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8, fields: 0, parts: 9 },
})
const formats = new Map([
  ['image/jpeg', buffer => buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))],
  ['image/png', buffer => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))],
  ['image/webp', buffer => buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'],
])

function cloudConfiguration(_req, _res, next) {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new HttpError(503, 'Cloudinary chưa được cấu hình.')
  }
  cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true })
  next()
}

function uploadImage(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: 'smashzone/products', resource_type: 'image', allowed_formats: ['jpg', 'jpeg', 'png', 'webp'], timeout: 15000,
    }, (error, result) => {
      if (error) reject(error)
      else resolve({ imageUrl: result.secure_url, publicId: result.public_id })
    })
    stream.once('error', reject)
    stream.end(buffer)
  })
}

router.post('/images', cloudConfiguration, upload.array('images', 8), async (req, res) => {
  if (!req.files?.length || req.files.some(file => !formats.get(file.mimetype)?.(file.buffer))) {
    throw new HttpError(400, 'Chọn từ 1 đến 8 ảnh JPEG, PNG hoặc WebP hợp lệ.')
  }
  const images = []
  try {
    for (const file of req.files) images.push(await uploadImage(file.buffer))
  } catch (error) {
    console.error('Image upload failed:', error.http_code || error.name)
    await Promise.allSettled(images.map(image => cloudinary.uploader.destroy(image.publicId)))
    throw new HttpError(502, 'Không thể tải ảnh lên Cloudinary.')
  }
  return ok(res, images, 201)
})

export default router
