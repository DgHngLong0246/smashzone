import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Empty, Loading, NotFound, Page, Pagination, RequestError, Resource } from '../../components/common/UI.jsx'
import { ProductGrid } from '../../components/products/ProductCard.jsx'
import { useResource, useTaxonomy } from '../../hooks/useResource.js'

const pageSize = 8

export default function Catalog() {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const taxonomy = useTaxonomy()
  const filters = Object.fromEntries(params)
  const category = taxonomy.categories.find(item => item.slug === slug)
  const request = useResource('/products', { ...filters, ...(slug && { category: slug }), limit: pageSize })
  if (taxonomy.loading) return <Loading />
  if (taxonomy.error) return <Page title="Sản phẩm"><RequestError error={taxonomy.error} retry={taxonomy.reload} /></Page>
  if (slug && !category) return <NotFound />

  function submit(event) {
    event.preventDefault()
    setParams([...new FormData(event.currentTarget)].filter(([, value]) => value.trim()))
  }

  function goToPage(value) {
    const next = new URLSearchParams(params)
    next.set('page', value)
    setParams(next)
  }

  return <Page title={category?.name || 'Sản phẩm'}>
    <div className="catalog-layout">
      <form key={params.toString().replace(/(?:^|&)page=[^&]*/g, '')} className="panel filters" onSubmit={submit}>
        <h2>Bộ lọc</h2>
        <label className="field">Tìm kiếm<input name="q" type="search" defaultValue={filters.q} /></label>
        {!category && <label className="field">Danh mục<select name="category" defaultValue={filters.category ?? ''}>
          <option value="">Tất cả</option>{taxonomy.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
        <label className="field">Thương hiệu<select name="brand" defaultValue={filters.brand ?? ''}>
          <option value="">Tất cả</option>{taxonomy.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label className="field">Giá từ (₫)<input name="min" type="number" min="0" defaultValue={filters.min} /></label>
        <label className="field">Giá đến (₫)<input name="max" type="number" min="0" defaultValue={filters.max} /></label>
        <label className="field">Tồn kho<select name="stock" defaultValue={filters.stock ?? ''}>
          <option value="">Tất cả</option><option value="available">Còn hàng</option><option value="soldout">Hết hàng</option>
        </select></label>
        <label className="field">Sắp xếp<select name="sort" defaultValue={filters.sort ?? 'newest'}>
          <option value="newest">Mới nhất</option><option value="popular">Bán chạy</option>
          <option value="price-asc">Giá tăng dần</option><option value="price-desc">Giá giảm dần</option>
        </select></label>
        <button className="solid">Áp dụng</button><Link to={category ? '/categories/' + category.slug : '/products'}>Xóa bộ lọc</Link>
      </form>
      <div><Resource request={request}>{(items, meta) => <>
        <p className="result-count" aria-live="polite">{meta.total} sản phẩm</p>
        {items.length ? <ProductGrid items={items} /> : <Empty title="Không tìm thấy sản phẩm" />}
        <Pagination meta={meta} onPage={goToPage} />
      </>}</Resource></div>
    </div>
  </Page>
}
