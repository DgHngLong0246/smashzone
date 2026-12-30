import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Grid3X3, LayoutGrid, Sparkles, Flame, Zap, Package, ShieldCheck, Truck } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { Empty, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { policies } from '../../services/storeInfo.js'
import { freeShippingMinimum, money } from '../../utils/format.js'

function SectionTitle({ icon: Icon, children, id, as: Heading = "h2" }) {
  return <Heading className="store-title" id={id}><span><Icon size={23} aria-hidden="true" /></span>{children}</Heading>
}

function Showcase(props) {
  const anchor = useRef(null)
  const [ready, setReady] = useState(() => !('IntersectionObserver' in window))
  useEffect(() => {
    if (ready) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setReady(true)
    }, { rootMargin: '350px 0px' })
    observer.observe(anchor.current)
    return () => observer.disconnect()
  }, [ready])
  return ready ? <ProductShowcase {...props} /> : <div ref={anchor} style={{ minHeight: 360 }} aria-hidden="true" />
}

function ProductShowcase({ tone, icon, title, params, path = '/products', actions, empty }) {
  const request = useResource(path, params)
  return (
    <section className="wrap store-section" data-tone={tone}>
      <div className="section-heading">
        <SectionTitle icon={icon}>{title}</SectionTitle>
        {actions ?? <Link to={'/products?' + new URLSearchParams({ ...params, limit: '12' })}>Xem tất cả <ArrowRight size={16} aria-hidden="true" /></Link>}
      </div>
      <Resource request={request}>
        {items => items.length ? <ProductGrid items={items} /> : empty ?? <Empty title="Chưa có sản phẩm phù hợp" />}
      </Resource>
    </section>
  )
}

function NewProductCarousel({ items }) {
  const track = useRef(null)
  const [position, setPosition] = useState('none')

  function updatePosition() {
    if (!track.current) return
    const { scrollLeft, scrollWidth, clientWidth } = track.current
    const end = scrollWidth - clientWidth
    setPosition(end <= 1 ? 'none' : scrollLeft <= 1 ? 'start' : scrollLeft >= end - 1 ? 'end' : 'middle')
  }

  useEffect(() => {
    const observer = new ResizeObserver(updatePosition)
    observer.observe(track.current)
    return () => observer.disconnect()
  }, [])

  function move(direction) {
    const viewport = track.current
    const gap = parseFloat(getComputedStyle(viewport.firstElementChild).columnGap)
    viewport.scrollBy({ left: direction * (viewport.clientWidth + gap) })
  }

  return (
    <div className="new-products-carousel" data-scrollable={position !== 'none'}>
      <button type="button" className="new-products-prev" aria-label="Sản phẩm trước"
        aria-controls="new-products-track" disabled={position === 'none' || position === 'start'} onClick={() => move(-1)}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <div id="new-products-track" className="new-products-track" role="region"
        aria-label="Danh sách sản phẩm mới" tabIndex={position === 'none' ? undefined : 0} ref={track} onScroll={updatePosition}>
        <ProductGrid items={items} />
      </div>
      <button type="button" className="new-products-next" aria-label="Sản phẩm tiếp theo"
        aria-controls="new-products-track" disabled={position === 'none' || position === 'end'} onClick={() => move(1)}>
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  )
}

function NewProducts({ categories }) {
  const [category, setCategory] = useState('')
  const filters = { sort: 'newest', ...(category && { category }) }
  const request = useResource('/products', { ...filters, limit: 15 })

  return (
    <section className="wrap store-section new-products" data-tone="cyan" aria-labelledby="new-products-title">
      <SectionTitle icon={Sparkles} id="new-products-title">Sản phẩm mới</SectionTitle>
      <div className="new-products-panel">
        <div className="new-products-filters" role="group" aria-label="Lọc sản phẩm mới theo danh mục">
          <button type="button" aria-pressed={!category} onClick={() => setCategory('')}>Tất cả</button>
          {categories.map(item => (
            <button type="button" key={item.id} aria-pressed={category === item.slug}
              onClick={() => setCategory(item.slug)}>{item.name}</button>
          ))}
        </div>
        <Resource request={request}>
          {items => items.length
            ? <NewProductCarousel key={category} items={items} />
            : <Empty title="Chưa có sản phẩm phù hợp" />}
        </Resource>
      </div>
      <Link className="new-products-all" to={'/products?' + new URLSearchParams({ ...filters, limit: '12' })}>Xem tất cả <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  )
}

export default function Home() {
  const { categories } = useOutletContext()
  const [period, setPeriod] = useState('30')

  return (
    <>
      <section className="wrap store-section home-categories" aria-labelledby="home-categories-title">
        <div className="section-heading">
          <SectionTitle as="h1" icon={LayoutGrid} id="home-categories-title">Mua theo danh mục</SectionTitle>
          <Link to="/products/all">Tất cả sản phẩm <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <Resource request={categories}>{items => items.length ? <ul className="quick-categories">
          {items.map(category => <li key={category.id}>
            <Link to={'/products/category/' + category.slug}>
              <span className="quick-category-photo">
                {category.imageUrl
                  ? <ProductImage product={{ name: '', images: [{ imageUrl: category.imageUrl.replace(/^\/images\/category-[0-8]\.jpg$/, path => path.replace('.jpg', '.webp')) }] }} sizes="72px" loading="lazy" />
                  : <Grid3X3 size={22} aria-hidden="true" />}
              </span>
              <strong>{category.name}</strong>
            </Link>
          </li>)}
        </ul> : <Empty title="Chưa có danh mục" />}</Resource>
      </section>

      <NewProducts categories={categories.data ?? []} />

      {/* Bán chạy */}
      <Showcase tone="peach" icon={Flame} title="Bán chạy" path="/shopping/best-sellers" params={{ period }}
        empty={<Empty title="Chưa có dữ liệu bán chạy trong kỳ này">
          <Link className="outline" to="/products/all?stock=available&sort=newest">Xem sản phẩm còn hàng</Link>
        </Empty>} actions={
        <label className="field">
          <span className="sr-only">Thời gian bán chạy</span>
          <select value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="7">7 ngày</option>
            <option value="30">30 ngày</option>
            <option value="90">90 ngày</option>
            <option value="all">Tất cả thời gian</option>
          </select>
        </label>} />

      {/* Đang khuyến mãi */}
      <Showcase tone="pink" icon={Zap} title="Đang khuyến mãi" params={{ promo: 'true', limit: 4 }} />

      {/* Service links */}
      <section className="wrap store-section" data-tone="mint" aria-label="Dịch vụ cửa hàng">
        <SectionTitle icon={ShieldCheck}>Dịch vụ cửa hàng</SectionTitle>
        <div className="service-links">
          <Link to="/policies/shipping">
            <span className="service-icon"><Truck size={22} aria-hidden="true" /></span>
            <span className="service-text">
              <span>Vận chuyển</span>
              <span className="service-desc">Miễn phí từ {money(freeShippingMinimum)} tiền hàng</span>
            </span>
          </Link>
          <Link to="/policies/warranty">
            <span className="service-icon"><ShieldCheck size={22} aria-hidden="true" /></span>
            <span className="service-text">
              <span>Bảo hành</span>
              <span className="service-desc">{policies.warranty.body?.trim() ? 'Xem điều kiện và cách yêu cầu' : 'Xem thông tin bảo hành'}</span>
            </span>
          </Link>
          <Link to="/policies/returns">
            <span className="service-icon"><Package size={22} aria-hidden="true" /></span>
            <span className="service-text">
              <span>Đổi trả</span>
              <span className="service-desc">Xem thông tin đổi trả và đổi size</span>
            </span>
          </Link>
        </div>
      </section>
    </>
  )
}
