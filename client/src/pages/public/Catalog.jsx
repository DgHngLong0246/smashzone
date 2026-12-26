import { useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Empty, Loading, NotFound, Page, Pagination, RequestError, Resource } from '../../components/common/UI.jsx'
import { ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { useResource, useTaxonomy } from '../../hooks/useResource.js'
import Storefront from './Storefront.jsx'
import { categoryFields, garmentTypes, priceRanges } from '../../../../shared/catalog-fields.mjs'
import { money } from '../../utils/format.js'
import { catalogSearchParams } from '../../utils/catalogSearch.js'

const pageSize = 12
function CheckboxGroup({ title, name, options, selected }) {
  return <fieldset className="filter-group">
    <legend>{title}</legend>
    <div className="filter-options">
      {options.map(([value, label]) => <label key={value}>
        <input type="checkbox" name={name} value={value} defaultChecked={selected.includes(value)} />
        <span>{label}</span>
      </label>)}
    </div>
  </fieldset>
}

export default function Catalog() {
  const { slug } = useParams()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  if (!slug && pathname.replace(/\/$/, '') === '/products' && !params.size) return <Storefront />
  return <ProductListing key={slug ?? 'all'} slug={slug} />
}

function ProductListing({ slug }) {
  const [params, setParams] = useSearchParams()
  const taxonomy = useTaxonomy()
  const drawer = useRef(null)
  const comparison = useRef(null)
  const [compared, setCompared] = useState([])
  const filters = Object.fromEntries(params)
  const attributes = new URLSearchParams(filters.attrs)
  const category = taxonomy.categories.find(item => item.slug === slug)
  const selectedCategory = category ?? taxonomy.categories.find(item => [item.slug, item.id].includes(filters.category))
  const facets = useResource(selectedCategory ? '/categories/' + encodeURIComponent(selectedCategory.slug) + '/facets' : null)
  const request = useResource('/products', catalogSearchParams({ ...filters, ...(slug && { category: slug }), limit: pageSize }))
  const brands = filters.brands?.split(',') ?? (filters.brand ? [filters.brand] : [])
  const prices = filters.prices?.split(',') ?? []
  const activeGroups = [
    ...(filters.q ? [['Tìm kiếm', filters.q]] : []),
    ...(selectedCategory && !category ? [['Danh mục', selectedCategory.name]] : []),
    ...brands.map(value => ['Thương hiệu', taxonomy.brands.find(item => [item.id, item.slug].includes(value))?.name ?? value]),
    ...prices.flatMap(value => priceRanges[value] ? [['Mức giá', priceRanges[value].label]] : []),
    ...(filters.min || filters.max ? [['Mức giá', [filters.min, filters.max].filter(Boolean).map(money).join(' – ')]] : []),
    ...(filters.stock ? [['Tồn kho', filters.stock === 'available' ? 'Còn hàng' : 'Hết hàng']] : []),
    ...(filters.promo === 'true' ? [['Ưu đãi', 'Đang khuyến mãi']] : []),
    ...(filters.bundle === 'true' ? [['Loại sản phẩm', 'Combo']] : []),
    ...[...attributes].map(([key, value]) => [categoryFields[selectedCategory?.slug]?.[key]?.[0] ?? 'Thông số', value]),
  ]
  if (taxonomy.loading) return <Loading />
  if (taxonomy.error) return <Page title="Sản phẩm"><RequestError error={taxonomy.error} retry={taxonomy.reload} /></Page>
  if (slug && !category) return <NotFound />

  function submit(event) {
    event.preventDefault()
    const entries = [...new FormData(event.currentTarget)].filter(([, value]) => value.trim())
    const next = new URLSearchParams(entries.filter(([name]) => !['brands', 'prices'].includes(name) && !name.startsWith('attr:')))
    for (const name of ['brands', 'prices']) {
      const values = entries.filter(([key]) => key === name).map(([, value]) => value)
      if (values.length) next.set(name, values.join(','))
    }
    if (!next.has('prices')) {
      for (const key of ['min', 'max']) if (params.has(key)) next.set(key, params.get(key))
    }
    const attrs = new URLSearchParams(entries.filter(([name]) => name.startsWith('attr:')).map(([name, value]) => [name.slice(5), value]))
    if (attrs.size && (category || next.get('category') === (params.get('category') ?? null))) next.set('attrs', attrs.toString())
    setParams(next)
    drawer.current?.close()
  }

  function goToPage(value) {
    const next = new URLSearchParams(params)
    next.set('page', value)
    setParams(next)
  }

  const reset = category ? '/products/category/' + category.slug : '/products/all'
  const controls = <form key={params.toString().replace(/(?:^|&)page=[^&]*/g, '')} className="panel filters" onSubmit={submit}>
        <h2>Bộ lọc</h2>
        <label className="field">Tìm kiếm<input name="q" type="search" placeholder="Tên, mã mẫu, thương hiệu" defaultValue={filters.q} /></label>
        {!category && <label className="field">Danh mục<select name="category" defaultValue={filters.category ?? ''}>
          <option value="">Tất cả</option>{taxonomy.categories.map(item => <option key={item.id} value={filters.category === item.id ? item.id : item.slug}>{item.name}</option>)}
        </select></label>}
        <CheckboxGroup title="Chọn mức giá" name="prices" selected={prices}
          options={priceRanges.map((range, index) => [String(index), range.label])} />
        <CheckboxGroup title="Thương hiệu" name="brands"
          selected={taxonomy.brands.filter(item => brands.includes(item.id) || brands.includes(item.slug)).map(item => item.slug)}
          options={taxonomy.brands.filter(item => item._count?.products > 0).map(item => [item.slug, item.name])} />
        <label className="field">Tồn kho<select name="stock" defaultValue={filters.stock ?? ''}>
          <option value="">Tất cả</option><option value="available">Còn hàng</option><option value="soldout">Hết hàng</option>
        </select></label>
        <label className="field">Sắp xếp<select name="sort" defaultValue={filters.sort ?? 'newest'}>
          <option value="newest">Mới nhất</option><option value="popular">Bán chạy</option>
          <option value="price-asc">Giá tăng dần</option><option value="price-desc">Giá giảm dần</option>
        </select></label>
        {filters.promo && <input type="hidden" name="promo" value={filters.promo} />}
        {filters.bundle && <input type="hidden" name="bundle" value={filters.bundle} />}
        {facets.error && <RequestError error={facets.error} retry={facets.reload} />}
        {facets.data?.map(field => <CheckboxGroup key={field.key} title={field.label}
          name={'attr:' + field.key} selected={attributes.getAll(field.key)}
          options={field.values.map(value => [value, value])} />)}
        <button className="solid">Áp dụng</button><Link to={reset} onClick={() => drawer.current?.close()}>Xóa bộ lọc</Link>
      </form>
  return <Page title={category?.name || (filters.promo ? 'Khuyến mãi' : filters.bundle ? 'Combo cầu lông' : 'Sản phẩm')}>
    <nav className="breadcrumbs" aria-label="Đường dẫn"><Link to="/">Trang chủ</Link> / <Link to="/products">Danh mục</Link>
      {category && <span aria-current="page"> / {category.name}</span>}</nav>
    {category?.description && <p className="category-description">{category.description}</p>}
    {selectedCategory?.slug === 'quan-ao-cau-long' && <nav className="garment-links" aria-label="Loại trang phục">
      {[null, ...garmentTypes].map(type => {
        const next = new URLSearchParams(params)
        const attrs = new URLSearchParams(filters.attrs)
        attrs.delete('garment')
        if (type) attrs.append('garment', type)
        if (attrs.size) next.set('attrs', attrs.toString())
        else next.delete('attrs')
        next.delete('page')
        const active = type ? attributes.getAll('garment').includes(type) : !attributes.has('garment')
        return <Link className={active ? 'solid' : 'outline'} aria-current={active ? 'true' : undefined}
          key={type ?? 'all'} to={{ search: next.toString() }}>{type ?? 'Tất cả'}</Link>
      })}
    </nav>}
    <button type="button" className="outline show-filters" aria-haspopup="dialog" onClick={() => drawer.current.showModal()}>
      <SlidersHorizontal size={17} aria-hidden="true" /> Bộ lọc và sắp xếp
    </button>
    <dialog className="filter-drawer" aria-label="Bộ lọc sản phẩm" ref={drawer}>
      <button type="button" className="outline" onClick={() => drawer.current.close()}>Đóng bộ lọc</button>
      {controls}
    </dialog>
    <div className="catalog-layout">
      <aside className="catalog-sidebar">{controls}</aside>
      <div>
        {activeGroups.length > 0 && <div className="active-filters" aria-label="Đang lọc theo">
          {activeGroups.map(([label, value]) => <span key={label + value}>{label} · {value}</span>)}
          <Link to={reset}>Xóa bộ lọc</Link>
        </div>}
        <Resource request={request}>{(items, meta) => <>
        <p className="result-count" aria-live="polite">{meta.total} sản phẩm</p>
        {slug === 'vot-cau-long' && <div className="comparison-toolbar">
          <div className="button-row">{compared.map(item => <button type="button" key={item.id} className="outline"
            onClick={() => setCompared(current => current.filter(product => product.id !== item.id))}>Bỏ {item.name}</button>)}</div>
          <button type="button" className="solid" disabled={compared.length < 2} onClick={() => comparison.current.showModal()}>So sánh vợt ({compared.length}/3)</button>
        </div>}
        {items.length ? <ProductGrid items={items} comparisonFor={slug === 'vot-cau-long' ? item => {
          if (item.isBundle) return null
          const checked = compared.some(product => item.id === product.id)
          return {
            checked, disabled: !checked && compared.length >= 3,
            toggle: () => setCompared(current => checked
              ? current.filter(product => product.id !== item.id)
              : current.length < 3 ? [...current, item] : current),
          }
        } : undefined} /> : <Empty title="Không tìm thấy sản phẩm">
          <p>Thử đổi từ khóa, mở rộng mức giá hoặc bớt bộ lọc.</p>
          <div className="button-row">
            <Link className="outline" to={reset}>Xóa bộ lọc</Link>
            <Link className="solid" to={reset + '?stock=available'}>Xem sản phẩm còn hàng</Link>
          </div>
        </Empty>}
        <Pagination meta={meta} onPage={goToPage} />
      </>}</Resource></div>
    </div>
    <dialog ref={comparison} className="compare-dialog" aria-label="So sánh vợt">
      <div className="section-heading"><h2>So sánh vợt</h2><button type="button" className="outline" onClick={() => comparison.current.close()}>Đóng</button></div>
      <div className="table-panel"><table><thead><tr><th scope="col">Thông tin</th>{compared.map(item => <th scope="col" key={item.id}><Link to={'/products/' + item.slug}>{item.name}</Link></th>)}</tr></thead>
        <tbody><tr><th scope="row">Hình ảnh</th>{compared.map(item => <td key={item.id}><ProductImage product={item} /></td>)}</tr>
          {[
            ['Giá bán', item => money(item.price)], ['Thương hiệu', item => item.brand?.name],
            ...Object.values(categoryFields['vot-cau-long']).map(([label, scope]) => [label, item => item.specifications?.[label]
              || (scope === 'variant' && [...new Set(item.variants.map(variant => variant.options?.[label]).filter(Boolean))].join(', '))]),
          ].map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{compared.map(item => <td key={item.id}>{value(item) || 'Chưa cập nhật'}</td>)}</tr>)}
        </tbody></table></div>
    </dialog>
  </Page>
}
