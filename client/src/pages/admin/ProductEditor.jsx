import { useState } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Field, Loading, Page, RequestError, Resource } from '../../components/common/UI.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource, useTaxonomy } from '../../hooks/useResource.js'
import { api, applyFormError } from '../../services/api.js'
import { categoryFields, garmentTypes } from '../../../../shared/catalog-fields.mjs'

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
  modelCode: z.string().trim().max(150).transform(value => value || null),
  isActive: z.boolean(),
  price: price.transform(value => value || null),
  originalPrice: price, stock,
  specifications: pairs(80, 240).transform(readPairs),
  stringing: z.object({
    enabled: z.boolean(), min: z.coerce.number(), max: z.coerce.number(), fee: price,
    strings: z.string().transform(lines),
  }).refine(data => !data.enabled || (Number.isInteger(data.min) && Number.isInteger(data.max)
    && data.min >= 10 && data.max <= 50 && data.min <= data.max && data.fee > 0
    && data.strings.length > 0 && data.strings.length <= 10 && new Set(data.strings).size === data.strings.length
    && data.strings.every(value => value.length <= 90)), 'Kiểm tra mức căng, phụ phí và danh sách dây.')
    .transform(({ enabled, ...data }) => enabled ? data : null),
  isBundle: z.boolean(),
  components: z.array(z.object({
    productId: z.string().min(1, 'Chọn sản phẩm thành phần.'), variantId: z.string(),
    quantity: z.coerce.number().int().min(1).max(20),
  })).max(10),
  images: z.string().transform(lines).refine(values => values.length <= 8 && values.every(isImage), 'Nhập tối đa 8 URL ảnh HTTPS hoặc đường dẫn ảnh nội bộ.'),
  variants: z.array(z.object({
    variantId: z.string().optional(),
    sku: z.string().trim().min(2, 'Nhập mã SKU.').max(150),
    options: pairs(50, 100).transform(readPairs).refine(values => {
      const entries = Object.values(values)
      return entries.length > 0 && entries.length <= 6 && entries.every(Boolean)
    }, 'Nhập từ 1 đến 6 thuộc tính có giá trị.'),
    stock, isActive: z.boolean(),
    price: price.transform(value => value || null),
  })).max(50),
}).refine(values => !values.isActive || values.price !== null, { path: ['price'], message: 'Nhập giá trước khi đăng bán.' })
  .refine(values => !values.originalPrice || (values.price !== null && values.originalPrice >= values.price), { path: ['originalPrice'], message: 'Giá gốc phải lớn hơn hoặc bằng giá bán.' })
  .refine(values => !values.isBundle || values.components.length >= 2, { path: ['components'], message: 'Combo cần ít nhất hai thành phần.' })

function Editor({ product, taxonomy }) {
  const { notify } = useStore()
  const navigate = useNavigate()
  const [knownImages, setKnownImages] = useState(product?.images ?? [])
  const [uploading, setUploading] = useState(false)
  const form = useForm({ resolver: zodResolver(schema), defaultValues: {
    name: product?.name ?? '', description: product?.description ?? '',
    modelCode: product?.modelCode ?? '', isActive: product?.isActive ?? true,
    categoryId: product?.categoryId ?? '', brandId: product?.brandId ?? '',
    price: product?.price ?? '', originalPrice: product?.originalPrice ?? '', stock: product?.hasVariants ? 0 : (product?.stock ?? 0),
    images: (product?.images ?? []).map(item => item.imageUrl).join('\n'),
    specifications: formatPairs(product?.specifications),
    stringing: { enabled: Boolean(product?.stringing), min: product?.stringing?.min ?? '',
      max: product?.stringing?.max ?? '', fee: product?.stringing?.fee ?? '', strings: product?.stringing?.strings.join('\n') ?? '' },
    isBundle: Boolean(product?.isBundle),
    components: product?.components?.map(part => ({ ...part, variantId: part.variantId ?? '' })) ?? [],
    variants: (product?.variants ?? []).map(item => ({
      variantId: item.id, sku: item.sku, options: formatPairs(item.options), stock: item.stock, isActive: item.isActive, price: item.price ?? '',
    })),
  } })
  const { register, formState: { errors, isSubmitting } } = form
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'variants' })
  const parts = useFieldArray({ control: form.control, name: 'components' })
  const isBundle = form.watch('isBundle')
  const inventory = useResource(isBundle ? '/admin/products' : null, { visibility: 'all', limit: 100 }, true)
  const componentProducts = inventory.data?.filter(item => !item.isBundle && item.id !== product?.id) ?? []
  const variantInventory = product?.hasVariants || fields.length > 0
  const category = taxonomy.categories.find(item => item.id === form.watch('categoryId'))
  const categoryAttributes = Object.values(categoryFields[category?.slug] ?? {})

  function attributeInputs(path, attributes) {
    const values = readPairs(form.watch(path) ?? '')
    return attributes.map(([label]) => {
      const value = values[label] ?? ''
      function change(event) {
        const next = { ...values, [label]: event.target.value }
        if (!event.target.value) delete next[label]
        form.setValue(path, formatPairs(next), { shouldDirty: true, shouldValidate: true })
      }
      return <label className="field" key={label}>{label}
        {label === categoryFields['quan-ao-cau-long'].garment[0]
          ? <select value={value} onChange={change}>
              <option value="">Chọn nhóm</option>
              {value && !garmentTypes.includes(value) && <option>{value}</option>}
              {garmentTypes.map(type => <option key={type}>{type}</option>)}
            </select>
          : <input value={value} maxLength={path === 'specifications' ? 240 : 100} onChange={change} />}
      </label>
    })
  }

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

  async function submit({ images, variants, originalPrice, components, isBundle, ...values }) {
    const body = {
      ...values, stringing: category?.slug === 'vot-cau-long' && !isBundle ? values.stringing : null, originalPrice: originalPrice || null,
      stock: variantInventory || isBundle ? 0 : values.stock,
      images: [...new Set(images)].map(imageUrl => ({
        imageUrl, publicId: knownImages.find(item => item.imageUrl === imageUrl)?.publicId ?? null,
      })),
      ...(variantInventory && !isBundle && { variants: variants.map(({ variantId, ...item }) => ({ ...item, ...(variantId && { id: variantId }) })) }),
      ...(isBundle && { components: components.map(part => ({ ...part, variantId: part.variantId || null })) }),
    }
    try {
      if (product) await api.patch('/products/' + product.id, body)
      else await api.post('/products', body)
      notify('Đã lưu sản phẩm.')
      navigate('/admin/products')
    } catch (error) { applyFormError(form, error) }
  }

  const imageUrls = [...new Set(lines(form.watch('images') ?? ''))]
  function updateImages(next) {
    form.setValue('images', next.join('\n'), { shouldDirty: true, shouldValidate: true })
  }
  const disabled = uploading || isSubmitting
  return <Page title={product ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} actions={<Link className="outline" to="/admin/products">Về danh sách</Link>}>
    <form className="panel form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
      <Field label="Tên sản phẩm" error={errors.name}><input {...register('name')} /></Field>
      <Field label="Mã mẫu" error={errors.modelCode}><input {...register('modelCode')} /></Field>
      <label><input type="checkbox" {...register('isActive')} /> Hiển thị cho khách</label>
      {!product && <label><input type="checkbox" {...register('isBundle')} onChange={event => {
        form.setValue('isBundle', event.target.checked)
        if (event.target.checked) {
          form.setValue('variants', [])
          form.setValue('stringing.enabled', false)
        } else parts.replace([])
      }} /> Sản phẩm dạng combo</label>}
      <div className="form-grid">
        <Field label="Danh mục" error={errors.categoryId}><select {...register('categoryId')}><option value="">Chọn danh mục</option>
          {taxonomy.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Thương hiệu" error={errors.brandId}><select {...register('brandId')}><option value="">Chọn thương hiệu</option>
          {taxonomy.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      </div>
      <div className="form-grid">
        <Field label="Giá bán (₫)" error={errors.price}><input type="number" min="0.01" step="0.01" {...register('price')} /></Field>
        <Field label="Giá gốc (₫)" error={errors.originalPrice}><input type="number" min="0" step="0.01" {...register('originalPrice')} /></Field>
        {!variantInventory && !isBundle && <Field label="Tồn kho" error={errors.stock}><input type="number" min="0" {...register('stock')} /></Field>}
      </div>
      <Field label="Mô tả" error={errors.description}><textarea rows="4" {...register('description')} /></Field>
      {category?.slug === 'vot-cau-long' && !isBundle && <fieldset className="form-stack">
        <legend>Dịch vụ căng dây</legend>
        <label><input type="checkbox" {...register('stringing.enabled')} /> Cung cấp dịch vụ căng dây</label>
        {form.watch('stringing.enabled') && <>
          <div className="form-grid">
            <label className="field">Tối thiểu (lb)<input type="number" {...register('stringing.min')} /></label>
            <label className="field">Tối đa (lb)<input type="number" {...register('stringing.max')} /></label>
            <Field label="Phụ phí mỗi vợt (₫)" error={errors.stringing?.fee}><input type="number" min="0" step="0.01" {...register('stringing.fee')} /></Field>
          </div>
          <label className="field">Loại dây, mỗi dòng một loại<textarea {...register('stringing.strings')} rows="3" /></label>
          {errors.stringing?.message && <p className="form-error" role="alert">{errors.stringing.message}</p>}
        </>}
      </fieldset>}
      {isBundle && <fieldset className="form-stack"><legend>Thành phần combo</legend>
        {inventory.error && <RequestError error={inventory.error} retry={inventory.reload} />}
        {parts.fields.map((part, index) => {
          const path = 'components.' + index
          const selected = componentProducts.find(item => item.id === form.watch(path + '.productId'))
          return <div className="form-grid" key={part.id}>
            <Field label="Sản phẩm" error={errors.components?.[index]?.productId}>
              <select {...register(path + '.productId', { onChange: () => form.setValue(path + '.variantId', '') })}>
                <option value="">Chọn sản phẩm</option>
                {componentProducts.map(item => <option key={item.id} value={item.id}>{item.name}{!item.isActive ? ' (đang ẩn)' : ''}</option>)}
              </select>
            </Field>
            {selected?.hasVariants && <label className="field">SKU<select {...register(path + '.variantId')}>
              <option value="">Chọn SKU</option>
              {selected.variants.map(variant => <option key={variant.id} value={variant.id}>{variant.sku} · {variant.stock} còn</option>)}
            </select></label>}
            <Field label="Số lượng" error={errors.components?.[index]?.quantity}><input type="number" min="1" max="20" {...register(path + '.quantity')} /></Field>
            <button type="button" className="outline self-end" disabled={disabled} onClick={() => parts.remove(index)}>Bỏ thành phần</button>
          </div>
        })}
        {errors.components?.message && <p className="form-error" role="alert">{errors.components.message}</p>}
        <button type="button" className="outline self-start" disabled={disabled || inventory.loading || parts.fields.length >= 10}
          onClick={() => parts.append({ productId: '', variantId: '', quantity: 1 })}>Thêm thành phần</button>
      </fieldset>}
      {!isBundle && (!product || product.hasVariants) && <section className="form-stack">
        <h2>Biến thể</h2>
        {fields.map((field, index) => <fieldset key={field.id} className="panel form-stack">
          <legend>Biến thể {index + 1}</legend>
          <div className="form-grid">
            <Field label="SKU" error={errors.variants?.[index]?.sku}><input {...register('variants.' + index + '.sku')} /></Field>
            <Field label="Tồn kho biến thể" error={errors.variants?.[index]?.stock}><input type="number" min="0" {...register('variants.' + index + '.stock')} /></Field>
            <Field label="Giá riêng (₫), bỏ trống để dùng giá chung" error={errors.variants?.[index]?.price}><input type="number" min="0.01" step="0.01" {...register('variants.' + index + '.price')} /></Field>
            {attributeInputs('variants.' + index + '.options', categoryAttributes.filter(([, scope]) => scope === 'variant'))}
          </div>
          <Field label="Thuộc tính, mỗi dòng Tên = Giá trị" error={errors.variants?.[index]?.options}>
            <textarea rows="2" placeholder="Trọng lượng = 4U" {...register('variants.' + index + '.options')} />
          </Field>
          <div className="button-row">
            <label><input type="checkbox" {...register('variants.' + index + '.isActive')} /> Đang bán</label>
            {!field.variantId && <button type="button" className="outline" onClick={() => remove(index)}>Xóa biến thể</button>}
          </div>
        </fieldset>)}
        <button type="button" className="outline self-start" disabled={disabled || fields.length >= 50} onClick={() => append({ sku: '', options: '', stock: 0, isActive: true, price: '' })}>Thêm biến thể</button>
      </section>}
      <Field label="URL ảnh, mỗi dòng một ảnh" error={errors.images}><textarea rows="3" {...register('images')} /></Field>
      {imageUrls.length > 0 && <ul className="editor-image-list">
        {imageUrls.map((url, index) => <li key={url}>
          {isImage(url) && <img src={url} alt={'Ảnh sản phẩm ' + (index + 1)} />}
          <div className="button-row">
            {index === 0 ? <span>Ảnh đại diện</span> : <button type="button" className="outline" disabled={disabled}
              onClick={() => updateImages([url, ...imageUrls.filter(item => item !== url)])}>Đặt làm đại diện</button>}
            <button type="button" className="outline" disabled={disabled || index === 0} onClick={() => {
              const next = [...imageUrls]
              next.splice(index - 1, 2, url, next[index - 1])
              updateImages(next)
            }}>Di chuyển lên</button>
            <button type="button" className="outline" disabled={disabled}
              onClick={() => updateImages(imageUrls.filter(item => item !== url))}>Xóa ảnh</button>
          </div>
        </li>)}
      </ul>}
      <Field label={uploading ? 'Đang tải ảnh…' : 'Tải ảnh JPEG, PNG hoặc WebP'}><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled} onChange={upload} /></Field>
      <div className="form-grid">{attributeInputs('specifications', categoryAttributes.filter(([, scope]) => scope !== 'variant' || !variantInventory))}</div>
      <Field label="Thông số, mỗi dòng theo dạng Tên = Giá trị" error={errors.specifications}><textarea rows="5" {...register('specifications')} /></Field>
      {category?.slug === 'giay-cau-long' && <p>Nhập một dòng có tên <strong>Bảng size</strong> với thông số đã xác nhận cho mẫu giày này.</p>}
      {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button className="solid" disabled={disabled}>{isSubmitting ? 'Đang lưu…' : 'Lưu sản phẩm'}</button>
    </form>
  </Page>
}

export default function ProductEditor() {
  const { id } = useParams()
  const taxonomy = useTaxonomy(true)
  const request = useResource(id ? '/admin/products/' + id : null)
  if (taxonomy.loading) return <Loading />
  if (taxonomy.error) return <Page title="Sản phẩm"><RequestError error={taxonomy.error} retry={taxonomy.reload} /></Page>
  return <Resource request={request}>{product => <Editor key={id ?? 'new'} product={product} taxonomy={taxonomy} />}</Resource>
}
