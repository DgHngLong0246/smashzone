import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { prisma } from '../src/config/prisma.js'
import { slugify } from '../src/services/catalog.js'
import { specs } from './catalog-specs.js'
import { chartSources, describe, details } from './catalog-details.js'
import media from './catalog-media.json' with { type: 'json' }

const root = new URL('../../', import.meta.url)
const known = new Map(specs.map(([key, model, url, fields]) => [key, { model, url, fields }]))
const references = {
  'victor-p9200': 'https://ca.victorsport.com/product/p9200-a',
  'victor-thruster-f-enhanced': 'https://ca.victorsport.com/product/thruster-f-c',
  'hai-yen-s80': 'https://shopvnb.com/ong-cau-long-hai-yen-s80.html',
}
const blank = value => value == null || typeof value === 'string' && !value.trim()
const fileUrl = name => '/images/products/' + name
const directory = new URL('.npm-cache/catalog-backups/', root)
const source = await readFile(new URL('catalog-products.txt', import.meta.url), 'utf8')
const defaults = new Map(source.split(/\r?\n/).filter(line => line.includes(' | ')).map(line => {
  const [name,, feature] = line.split(' | ')
  return [slugify(name), { name, feature }]
}))

async function imageState(url) {
  if (/^\/images\/[a-z0-9_/-]+\.(webp|jpg|jpeg|png|avif)$/i.test(url)) {
    const file = await readFile(new URL('client/public' + url, root)).catch(() => null)
    if (!file?.length) return 'missing'
    return !url.endsWith('.webp') || file.toString('ascii', 8, 12) === 'WEBP' ? 'ok' : 'invalid'
  }
  // Do not request arbitrary URLs supplied by catalog editors.
  if (!/^https:\/\/(cdn\.shopvnb\.com|res\.cloudinary\.com)\//i.test(url)) return 'unchecked'
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error' })
    await r.body?.cancel()
    if ([404, 410].includes(r.status)) return 'missing'
    return r.ok && r.headers.get('content-type')?.startsWith('image/') ? 'ok' : 'unchecked'
  } catch { return 'unchecked' }
}

async function plan(p) {
  const key = p.catalogKey
  const entry = defaults.get(key)
  const info = known.get(key)
  const asset = media[key]
  const changes = {}
  const missing = []
  const photos = []
  const states = await Promise.all(p.images.map(i => imageState(i.imageUrl)))
  const invalid = states.flatMap((status, i) => status === 'ok' ? [] : [{ index: i, status }])
  const eligible = !p.archived && !p.isBundle && entry?.name === p.name
  if (eligible) {
    if (blank(p.modelCode) && info?.model) changes.modelCode = info.model
    const fields = { ...p.specifications }
    const additions = { ...info?.fields, ...details[key] }
    if (info?.url && !fields['Nguồn thông số']) additions['Nguồn thông số'] = info.url
    for (const [label, value] of Object.entries(additions)) {
      if (blank(fields[label])) fields[label] = value
    }
    if (Object.keys(fields).some(k => fields[k] !== p.specifications?.[k])) changes.specifications = fields
    // Only replace empty descriptions and exact seed stubs, never edited copy.
    if (blank(p.description) || p.description === p.name || (entry.feature && p.description === p.name + ' — ' + entry.feature)) {
      const copy = describe(key, p.category.slug, p.name, fields)
      if (copy !== p.description) changes.description = copy
    }
    if (!p.images.length && asset) {
      for (const [sortOrder, { file }] of asset.photos.entries()) {
        const imageUrl = fileUrl(file)
        if (await imageState(imageUrl) !== 'ok') throw Error('Missing asset: ' + file)
        photos.push({ productId: p.id, imageUrl, sortOrder })
      }
    }
    if (['giay-cau-long','quan-ao-cau-long'].includes(p.category.slug)) {
      if (blank(fields['Bảng size'])) missing.push('Bảng size')
      if (!p.variants.length) missing.push('Biến thể size bán thực tế')
    }
    if (!Object.keys(fields).filter(k => !k.startsWith('Nguồn')).length) missing.push('Thông số')
  }
  if (!p.images.length && !photos.length) missing.push('Ảnh')
  if (blank(changes.modelCode ?? p.modelCode)) missing.push('Mã mẫu')
  if (p.price == null) missing.push('Giá chưa công bố')
  if (invalid.length) missing.push('Kiểm tra URL ảnh')
  const sources = [...new Set([info?.url, references[key], chartSources[key], asset?.source].filter(Boolean))]
  return {
    product: p, changes, photos,
    report: { name: p.name, slug: p.slug, archived: p.archived, fields: Object.keys(changes),
      specs: Object.keys(changes.specifications ?? {}).filter(k => blank(p.specifications?.[k])),
      photos: photos.length, invalid, missing, sources },
  }
}

export async function fillCatalog({ apply = false, seed = false } = {}) {
  const rows = await prisma.product.findMany({
    orderBy: { slug: 'asc' }, include: { images: true, category: true, variants: true },
  })
  const plans = []
  for (const row of rows) plans.push(await plan(row))
  const pending = plans.filter(a => a.photos.length || Object.keys(a.changes).length)
  const photos = pending.flatMap(a => a.photos)
  const summary = {
    checked: rows.length, archived: rows.filter(r => r.archived).length, changed: pending.length,
    withNewPhotos: pending.filter(a => a.photos.length).length, photos: photos.length,
    descriptions: pending.filter(a => a.changes.description).length,
    specifications: pending.filter(a => a.changes.specifications).length,
    withoutPhotos: plans.filter(a => a.report.missing.includes('Ảnh')).length,
    flagged: plans.filter(a => a.report.invalid.length).length,
  }
  if (apply && pending.length) {
    await mkdir(directory, { recursive: true })
    const backup = new URL('before-' + Date.now() + '.json', directory)
    await writeFile(backup, JSON.stringify(pending.map(a => a.product)), { flag: 'wx', mode: 0o600 })
    console.log('Backup', backup.pathname)
    await prisma.$transaction(async tx => {
      for (const { product, changes, photos } of pending) {
        const where = { id: product.id, updatedAt: product.updatedAt, archived: false }
        if (photos.length) where.images = { none: {} }
        await tx.product.update({ where, data: { ...changes, updatedAt: new Date() } })
      }
      if (photos.length) await tx.productImage.createMany({ data: photos })
    }, { isolationLevel: 'Serializable', timeout: 180000, maxWait: 15000 })
  }
  if (!seed) {
    const file = apply ? 'catalog-report-' + Date.now() + '.json' : '.npm-cache/catalog-preview.json'
    await mkdir(directory, { recursive: true })
    await writeFile(new URL(file, root), JSON.stringify({ apply, summary, products: plans.map(p => p.report) }, null, 2) + '\n')
  }
  console.log(summary)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2)
    if (args.length > 1 || args.some(a => !['--apply','--dry-run'].includes(a))) throw Error('Use --dry-run or --apply')
    await fillCatalog({ apply: args.includes('--apply') })
  } catch (error) {
    console.error('Catalog update failed:', error.code || error.name)
    process.exitCode = 1
  } finally { await prisma.$disconnect() }
}
