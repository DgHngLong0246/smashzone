import { Link } from 'react-router-dom'
import { BaggageClaim, CircleDot, Feather, Footprints, Grid3X3, Shirt, WalletCards } from 'lucide-react'
import { ProductGrid } from '../../components/products/ProductCard.jsx'
import { Empty, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'

const categoryIcons = {
  'vot-cau-long': CircleDot, 'giay-cau-long': Footprints, 'quan-ao-cau-long': Shirt,
  'tui-va-balo': BaggageClaim, 'cau-long': Feather, 'day-cuoc': Grid3X3, 'phu-kien': WalletCards,
}

function Showcase({ title, sort }) {
  const request = useResource('/products', { sort, limit: 4 })
  return <section className="wrap store-section">
    <div className="section-heading"><h2>{title}</h2><Link to={'/products?sort=' + sort}>Xem tất cả</Link></div>
    <Resource request={request}>{products => products.length ? <ProductGrid items={products} /> : <Empty title="Chưa có sản phẩm" />}</Resource>
  </section>
}

export default function Home() {
  const categories = useResource('/categories', { limit: 7 })
  const brands = useResource('/brands', { limit: 5 })
  return <>
    <section className="hero">
      <div className="wrap hero-content">
        <h1>Dụng cụ cầu lông<br />cho mọi trận đấu</h1>
        <p>Vợt, giày và phụ kiện cho buổi tập và trận đấu tiếp theo.</p>
        <Link className="cta" to="/products">Khám phá sản phẩm</Link>
      </div>
    </section>
    <section className="wrap store-section">
      <div className="section-heading"><h2>Danh mục sản phẩm</h2></div>
      <Resource request={categories}>{items => <ul className="category-grid">{items.map(category => {
        const Icon = categoryIcons[category.slug] || Grid3X3
        return <li key={category.id}><Link to={'/categories/' + category.slug}><Icon size={25} aria-hidden="true" />{category.name}</Link></li>
      })}</ul>}</Resource>
    </section>
    <Showcase title="Bán chạy" sort="popular" />
    <section className="wrap"><div className="promo">
      <div><h2>Miễn phí vận chuyển</h2><p>Cho đơn hàng từ 1.000.000 ₫.</p></div>
      <Link className="solid" to="/products">Mua sắm ngay</Link>
    </div></section>
    <Showcase title="Hàng mới về" sort="newest" />
    <section className="wrap store-section">
      <div className="section-heading"><h2>Thương hiệu nổi bật</h2><Link to="/brands">Xem thương hiệu</Link></div>
      <Resource request={brands}>{items => <div className="brand-grid">{items.map(brand => <Link key={brand.id} to={'/products?brand=' + brand.id}>{brand.name}</Link>)}</div>}</Resource>
    </section>
  </>
}
