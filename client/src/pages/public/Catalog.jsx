import { useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Empty, Loading, NotFound, Page, Pagination, RequestError, Resource } from '../../components/common/UI.jsx'
import { ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { useResource, useTaxonomy } from '../../hooks/useResource.js'
import Storefront from './Storefront.jsx'
import { categoryFields } from '../../../../shared/catalog-fields.mjs'
import { money } from '../../utils/format.js'

const pageSize = 12
const priceRanges = [
  { label: 'Dưới 500.000 ₫', max: 499999.99 },
  { label: '500.000 ₫ – dưới 1,5 triệu ₫', min: 500000, max: 1499999.99 },
  { label: '1,5 – dưới 3 triệu ₫', min: 1500000, max: 2999999.99 },
  { label: '3 – dưới 5 triệu ₫', min: 3000000, max: 4999999.99 },
  { label: 'Từ 5 triệu ₫', min: 5000000 },
]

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
  const currentMin = filters.min === undefined ? undefined : Number(filters.min)
  const currentMax = filters.max === undefined ? undefined : Number(filters.max)
  const priceIndex = priceRanges.findIndex(range => range.min === currentMin && range.max === currentMax)
  const priceRange = priceIndex >= 0 ? String(priceIndex) : params.has('min') || params.has('max') ? 'custom' : ''
  const attributes = new URLSearchParams(filters.attrs)
  const category = taxonomy.categories.find(item => item.slug === slug)
  const facets = useResource(slug ? '/categories/' + encodeURIComponent(slug) + '/facets' : null)
  const request = useResource('/products', { ...filters, ...(slug && { category: slug }), limit: pageSize })
  if (taxonomy.loading) return <Loading />
  if (taxonomy.error) return <Page title="Sản phẩm"><RequestError error={taxonomy.error} retry={taxonomy.reload} /></Page>
  if (slug && !category) return <NotFound />

  function submit(event) {
    event.preventDefault()
    const entries = [...new FormData(event.currentTarget)].filter(([, value]) => value.trim())
    const next = new URLSearchParams(entries.filter(([name]) => name !== 'priceRange' && !name.startsWith('attr:')))
    const chosenRange = entries.find(([name]) => name === 'priceRange')?.[1]
    const bounds = chosenRange === 'custom' ? filters : priceRanges[chosenRange]
    for (const key of ['min', 'max']) {
      if (bounds?.[key] !== undefined) next.set(key, bounds[key])
    }
    const attrs = new URLSearchParams(entries.filter(([name]) => name.startsWith('attr:')).map(([name, value]) => [name.slice(5), value]))
    if (attrs.size) next.set('attrs', attrs.toString())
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
        <label className="field">Tìm kiếm<input name="q" type="search" defaultValue={filters.q} /></label>
        {!category && <label className="field">Danh mục<select name="category" defaultValue={filters.category ?? ''}>
          <option value="">Tất cả</option>{taxonomy.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
        <label className="field">Thương hiệu<select name="brand" defaultValue={filters.brand ?? ''}>
          <option value="">Tất cả</option>{taxonomy.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label className="field">Khoảng giá<select name="priceRange" defaultValue={priceRange}>
          <option value="">Tất cả mức giá</option>
          {priceRanges.map((range, index) => <option key={range.label} value={index}>{range.label}</option>)}
          {priceRange === 'custom' && <option value="custom">Khoảng giá từ liên kết</option>}
        </select></label>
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
        {facets.data?.map(field => <label className="field" key={field.key}>{field.label}
          <select name={'attr:' + field.key} defaultValue={attributes.get(field.key) ?? ''}>
            <option value="">Tất cả</option>{field.values.map(value => <option key={value}>{value}</option>)}
          </select></label>)}
        <button className="solid">Áp dụng</button><Link to={reset} onClick={() => drawer.current?.close()}>Xóa bộ lọc</Link>
      </form>
  return <Page title={category?.name || (filters.promo ? 'Khuyến mãi' : filters.bundle ? 'Combo cầu lông' : 'Sản phẩm')}>
    <nav className="breadcrumbs" aria-label="Đường dẫn"><Link to="/">Trang chủ</Link> / <Link to="/products">Danh mục</Link>
      {category && <span aria-current="page"> / {category.name}</span>}</nav>
    {category?.description && <p className="category-description">{category.description}</p>}
    <button type="button" className="outline show-filters" onClick={() => drawer.current.showModal()}>Bộ lọc và sắp xếp</button>
    <dialog className="filter-drawer" aria-label="Bộ lọc sản phẩm" ref={drawer}>
      <button type="button" className="outline" onClick={() => drawer.current.close()}>Đóng bộ lọc</button>
      {controls}
    </dialog>
    <div className="catalog-layout">
      <aside className="catalog-sidebar">{controls}</aside>
      <div><Resource request={request}>{(items, meta) => <>
        <p className="result-count" aria-live="polite">{meta.total} sản phẩm</p>
        {slug === 'vot-cau-long' && <div className="comparison-toolbar">
          <div className="button-row">{compared.map(item => <button type="button" key={item.id} className="outline"
            onClick={() => setCompared(current => current.filter(product => product.id !== item.id))}>Bỏ {item.name}</button>)}</div>
          <button type="button" className="solid" disabled={compared.length < 2} onClick={() => comparison.current.showModal()}>So sánh vợt ({compared.length}/3)</button>
        </div>}
        {items.length ? <ProductGrid items={items} renderExtra={slug === 'vot-cau-long' ? item => {
          if (item.isBundle) return null
          const checked = compared.some(product => item.id === product.id)
          return <label className="compare-choice"><input type="checkbox" checked={checked} disabled={!checked && compared.length >= 3}
            onChange={event => setCompared(current => event.target.checked ? [...current, item] : current.filter(product => product.id !== item.id))} /> So sánh <span className="sr-only">{item.name}</span></label>
        } : undefined} /> : <Empty title="Không tìm thấy sản phẩm" />}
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
