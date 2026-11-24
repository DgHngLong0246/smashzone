import { Grid3X3, Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Empty, Resource } from '../../components/common/UI.jsx'
import { ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { useResource } from '../../hooks/useResource.js'

export default function Storefront() {
  const navigate = useNavigate()
  const categories = useResource('/categories', { limit: 100 }, true)
  const promotions = useResource('/products', { promo: 'true', stock: 'available', limit: 4 })

  function search(event) {
    event.preventDefault()
    const q = new FormData(event.currentTarget).get('q').trim()
    if (q) navigate('/products?' + new URLSearchParams({ q }))
  }

  return <div className="wrap page store-catalog">
    <header className="catalog-intro">
      <h1>Khám phá sản phẩm</h1>
      <form role="search" className="search catalog-search" onSubmit={search}>
        <input type="search" name="q" placeholder="Tìm vợt, giày, phụ kiện…" aria-label="Tìm trong cửa hàng" required />
        <button aria-label="Tìm kiếm"><Search size={20} aria-hidden="true" /></button>
      </form>
    </header>
    <section className="store-section" aria-label="Danh mục sản phẩm">
      <div className="section-heading"><h2>Danh mục sản phẩm</h2><div className="button-row"><Link to="/products?bundle=true">Combo</Link><Link to="/products/all">Tất cả sản phẩm</Link></div></div>
      <Resource request={categories}>{items => items.length ? <ul className="category-cards">
        {items.map(category => <li key={category.id}><Link className="category-card" to={'/products/category/' + category.slug}>
          <div className="category-card-photo">{category.imageUrl
            ? <ProductImage product={{ name: category.name, images: [{ imageUrl: category.imageUrl }] }} loading="lazy" />
            : <Grid3X3 aria-hidden="true" />}</div>
          <div className="category-card-copy"><h3>{category.name}</h3>
            <span>{category._count.products} sản phẩm còn hàng</span><strong>Xem danh mục</strong></div>
        </Link></li>)}
      </ul> : <Empty title="Chưa có danh mục" />}</Resource>
    </section>
    {categories.data?.some(category => category.slug === 'vot-cau-long') && <section className="store-section">
      <div className="section-heading"><h2>Chọn vợt theo lối chơi</h2>
        <Link to="/products/category/vot-cau-long?stock=available&sort=popular">Tìm vợt phù hợp</Link></div>
      <p>Lọc vợt còn hàng theo ngân sách, thương hiệu, lối chơi và trình độ khi sản phẩm có thông số tương ứng.</p>
    </section>}
    <section className="store-section" aria-label="Khuyến mãi">
      <div className="section-heading"><h2>Đang khuyến mãi</h2><Link to="/products?promo=true">Xem tất cả</Link></div>
      <Resource request={promotions}>{items => items.length ? <ProductGrid items={items} /> : <Empty title="Chưa có khuyến mãi" />}</Resource>
    </section>
  </div>
}
