import { useState } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Field, Loading, Page, RequestError, Resource } from '../../components/common/UI.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource, useTaxonomy } from '../../hooks/useResource.js'
import { api, applyFormError } from '../../services/api.js'

const lines = value => value.split('\n').map(line => line.trim()).filter(Boolean)
const readPairs = value => Object.fromEntries(lines(value).map(line => {
  const split = line.indexOf('=')
  return [line.slice(0, split).trim(), line.slice(split + 1).trim()]
}))
const formatPairs = values => Object.entries(values ?? {}).map(([name, value]) => name + ' = ' + value).join('\n')
const pairs = (maxKey, maxValue) => z.string().refine(value => lines(value).every(line => {
  const separator = line.indexOf('=')
  return separator > 0 && line.slice(0, separator).trim().length > 0
    && line.slice(0, separator).trim().length <= maxKey && line.slice(separator + 1).trim().length <= maxValue
}), 'Dùng định dạng Tên = Giá trị.')
const isImage = value => /^\/(?!\/)[a-z0-9_./-]+$/i.test(value) || /^https:\/\//i.test(value) && URL.canParse(value)
const price = z.coerce.number().min(0).max(9999999999)
  .refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.0001, 'Dùng tối đa hai chữ số thập phân.')
const stock = z.coerce.number().int().min(0).max(1_000_000)
const schema = z.object({
  name: z.string().trim().min(2, 'Nhập tên sản phẩm.').max(150),
  description: z.string().trim().min(5, 'Nhập mô tả sản phẩm.').max(4000),
  categoryId: z.string().min(1, 'Chọn danh mục.'),
  brandId: z.string().min(1, 'Chọn thương hiệu.'),
  price: price.refine(value => value > 0, 'Giá bán phải lớn hơn 0.'),
  originalPrice: price, stock,
  specifications: pairs(80, 240).transform(readPairs),
  images: z.string().transform(lines).refine(values => values.length <= 8 && values.every(isImage), 'Nhập tối đa 8 URL ảnh HTTPS hoặc đường dẫn ảnh nội bộ.'),
  variants: z.array(z.object({
    variantId: z.string().optional(),
    sku: z.string().trim().min(2, 'Nhập mã SKU.').max(150),
    options: pairs(50, 100).transform(readPairs).refine(values => {
      const entries = Object.values(values)
      return entries.length > 0 && entries.length <= 6 && entries.every(Boolean)
    }, 'Nhập từ 1 đến 6 thuộc tính có giá trị.'),
    stock, isActive: z.boolean(),
  })).max(50),
}).refine(values => !values.originalPrice || values.originalPrice >= values.price, { path: ['originalPrice'], message: 'Giá gốc phải lớn hơn hoặc bằng giá bán.' })

function Editor({ product, taxonomy }) {
  const { notify } = useStore()
  const navigate = useNavigate()
  const [knownImages, setKnownImages] = useState(product?.images ?? [])
  const [uploading, setUploading] = useState(false)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: {
    name: product?.name ?? '', description: product?.description ?? '',
    categoryId: product?.categoryId ?? '', brandId: product?.brandId ?? '',
    price: product?.price ?? '', originalPrice: product?.originalPrice ?? '', stock: product?.hasVariants ? 0 : (product?.stock ?? 0),
    images: (product?.images ?? []).map(item => item.imageUrl).join('\n'),
    specifications: formatPairs(product?.specifications),
    variants: (product?.variants ?? []).map(item => ({
      variantId: item.id, sku: item.sku, options: formatPairs(item.options), stock: item.stock, isActive: item.isActive,
    })),
  } })
  const { register, formState: { errors, isSubmitting } } = form
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'variants' })
  const variantInventory = product?.hasVariants || fields.length > 0

  async function upload(event) {
    const input = event.target
    const files = [...input.files]
    input.value = ''
    if (!files.length) return
    const current = lines(form.getValues('images'))
    if (current.length + files.length > 8 || files.some(file => file.size > 5 * 1024 * 1024)) {
      form.setError('images', { message: 'Chọn tối đa 8 ảnh, mỗi ảnh tối đa 5 MiB.' })
      return
    }
    setUploading(true)
    try {
      const body = new FormData()
      for (const file of files) body.append('images', file)
      const { data } = await api.post('/admin/uploads/images', body, { timeout: 150000 })
      setKnownImages(previous => [...previous, ...data])
      form.setValue('images', [...lines(form.getValues('images')), ...data.map(item => item.imageUrl)].join('\n'), { shouldValidate: true })
    } catch (error) { form.setError('images', { message: error.message }) } finally { setUploading(false) }
  }

  async function submit({ images, variants, originalPrice, ...values }) {
    const body = {
      ...values, originalPrice: originalPrice || null,
      stock: variantInventory ? 0 : values.stock,
      images: [...new Set(images)].map(imageUrl => ({
        imageUrl, publicId: knownImages.find(item => item.imageUrl === imageUrl)?.publicId ?? null,
      })),
      ...(variantInventory && { variants: variants.map(({ variantId, ...item }) => ({ ...item, ...(variantId && { id: variantId }) })) }),
    }
    try {
      if (product) await api.patch('/products/' + product.id, body)
      else await api.post('/products', body)
      notify('Đã lưu sản phẩm.')
      navigate('/admin/products')
    } catch (error) { applyFormError(form, error) }
  }

  const disabled = uploading || isSubmitting
  return <Page title={product ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} actions={<Link className="outline" to="/admin/products">Về danh sách</Link>}>
    <form className="panel form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
      <Field label="Tên sản phẩm" error={errors.name}><input {...register('name')} /></Field>
      <div className="form-grid">
        <Field label="Danh mục" error={errors.categoryId}><select {...register('categoryId')}><option value="">Chọn danh mục</option>
          {taxonomy.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Thương hiệu" error={errors.brandId}><select {...register('brandId')}><option value="">Chọn thương hiệu</option>
          {taxonomy.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      </div>
      <div className="form-grid">
        <Field label="Giá bán (₫)" error={errors.price}><input type="number" min="0.01" step="0.01" {...register('price')} /></Field>
        <Field label="Giá gốc (₫)" error={errors.originalPrice}><input type="number" min="0" step="0.01" {...register('originalPrice')} /></Field>
        {!variantInventory && <Field label="Tồn kho" error={errors.stock}><input type="number" min="0" {...register('stock')} /></Field>}
      </div>
      <Field label="Mô tả" error={errors.description}><textarea rows="4" {...register('description')} /></Field>
      {(!product || product.hasVariants) && <section className="form-stack">
        <h2>Biến thể</h2>
        {fields.map((field, index) => <fieldset key={field.id} className="panel form-stack">
          <legend>Biến thể {index + 1}</legend>
          <div className="form-grid">
            <Field label="SKU" error={errors.variants?.[index]?.sku}><input {...register('variants.' + index + '.sku')} /></Field>
            <Field label="Tồn kho biến thể" error={errors.variants?.[index]?.stock}><input type="number" min="0" {...register('variants.' + index + '.stock')} /></Field>
          </div>
          <Field label="Thuộc tính, mỗi dòng Tên = Giá trị" error={errors.variants?.[index]?.options}>
            <textarea rows="2" placeholder="Trọng lượng = 4U" {...register('variants.' + index + '.options')} />
          </Field>
          <div className="button-row">
            <label><input type="checkbox" {...register('variants.' + index + '.isActive')} /> Đang bán</label>
            {!field.variantId && <button type="button" className="outline" onClick={() => remove(index)}>Xóa biến thể</button>}
          </div>
        </fieldset>)}
        <button type="button" className="outline self-start" disabled={disabled || fields.length >= 50} onClick={() => append({ sku: '', options: '', stock: 0, isActive: true })}>Thêm biến thể</button>
      </section>}
      <Field label="URL ảnh, mỗi dòng một ảnh" error={errors.images}><textarea rows="3" {...register('images')} /></Field>
      <Field label={uploading ? 'Đang tải ảnh…' : 'Tải ảnh JPEG, PNG hoặc WebP'}><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled} onChange={upload} /></Field>
      <Field label="Thông số, mỗi dòng theo dạng Tên = Giá trị" error={errors.specifications}><textarea rows="5" {...register('specifications')} /></Field>
      {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button className="solid" disabled={disabled}>{isSubmitting ? 'Đang lưu…' : 'Lưu sản phẩm'}</button>
    </form>
  </Page>
}

export default function ProductEditor() {
  const { id } = useParams()
  const taxonomy = useTaxonomy()
  const request = useResource(id ? '/admin/products/' + id : null)
  if (taxonomy.loading) return <Loading />
  if (taxonomy.error) return <Page title="Sản phẩm"><RequestError error={taxonomy.error} retry={taxonomy.reload} /></Page>
  return <Resource request={request}>{product => <Editor key={id ?? 'new'} product={product} taxonomy={taxonomy} />}</Resource>
}
