import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Package, ShieldCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { Empty, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'

function Hero({ banners }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [autoplay, setAutoplay] = useState(true)
  const touch = useRef(null)
  const count = banners.length
  const banner = banners[index % count]
  function move(offset) { setIndex(current => (current + offset + count) % count) }
  useEffect(() => {
    if (paused || !autoplay || count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setIndex(current => (current + 1) % count), 6500)
    return () => clearInterval(timer)
  }, [count, paused, autoplay])

  return (
    <section className="wrap" aria-label="Chương trình nổi bật">
      <div className="home-hero"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false) }}
        onTouchStart={event => { touch.current = event.touches[0].clientX }}
        onTouchEnd={event => {
          if (touch.current === null) return
          const distance = event.changedTouches[0].clientX - touch.current
          touch.current = null
          if (count > 1 && Math.abs(distance) > 50) { setAutoplay(false); move(distance > 0 ? -1 : 1) }
        }}>
        <div className="home-hero-copy">
          <h1>{banner?.title ?? 'Trang bị cho trận đấu tiếp theo'}</h1>
          {!banner && <p>Vợt, giày và phụ kiện cầu lông cho từng lối chơi.</p>}
          <Link className="cta" to={banner?.link ?? '/products'}>
            {banner ? 'Xem chương trình' : 'Khám phá sản phẩm'}
          </Link>
          {count > 1 &&
            <div className="hero-controls">
              <button type="button" aria-label="Banner trước" onClick={() => move(-1)}>
                <ChevronLeft size={18} />
              </button>
              {banners.map((item, position) =>
                <button type="button" key={item.id} className="hero-dot"
                  aria-label={'Banner ' + (position + 1)}
                  aria-pressed={position === index % count}
                  onClick={() => setIndex(position)} />)}
              <button type="button" aria-label="Banner tiếp theo" onClick={() => move(1)}>
                <ChevronRight size={18} />
              </button>
              <button type="button" className="hero-pause" onClick={() => setAutoplay(value => !value)}>
                {autoplay ? 'Tạm dừng' : 'Phát'}
              </button>
            </div>}
        </div>
        <div className="home-hero-image">
          {banner
            ? <ProductImage product={{ name: banner.title, images: [{ imageUrl: banner.imageUrl }] }}
                sizes="(min-width: 768px) 55vw, 100vw" fetchPriority={index === 0 ? 'high' : 'auto'} />
            : <img src="/images/hero.jpg" alt="" fetchPriority="high" />}
        </div>
      </div>
    </section>
  )
}

function Showcase({ title, params, path = '/products', actions }) {
  const request = useResource(path, params)
  return (
    <section className="wrap store-section">
      <div className="section-heading">
        <h2>{title}</h2>
        {actions ?? <Link to={'/products?' + new URLSearchParams({ ...params, limit: '12' })}>Xem tất cả</Link>}
      </div>
      <Resource request={request}>
        {items => items.length ? <ProductGrid items={items} /> : <Empty title="Chưa có sản phẩm phù hợp" />}
      </Resource>
    </section>
  )
}

function NewProductCarousel({ items }) {
  const track = useRef(null)
  const [position, setPosition] = useState('none')

  function updatePosition() {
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
    <section className="wrap store-section new-products" aria-labelledby="new-products-title">
      <h2 id="new-products-title">Sản phẩm mới</h2>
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
      <Link className="new-products-all" to={'/products?' + new URLSearchParams({ ...filters, limit: '12' })}>Xem tất cả</Link>
    </section>
  )
}

export default function Home() {
  const categories = useResource('/categories', { limit: 100 }, true)
  const banners = useResource('/shopping/banners')
  const [period, setPeriod] = useState('30')

  return (
    <>
      {/* Hero */}
      <Hero banners={banners.data ?? []} />

      {/* Danh mục sản phẩm */}
      <section className="wrap store-section">
        <div className="section-heading">
          <h2>Danh mục sản phẩm</h2>
          <Link to="/products/all">Xem danh mục</Link>
        </div>
        <Resource request={categories}>
          {items => (
            <ul className="home-category-grid">
              {items.slice(0, 8).map(category => (
                <li key={category.id}>
                  <Link to={'/products/category/' + category.slug}>
                    {category.imageUrl &&
                      <img src={category.imageUrl} alt="" loading="lazy" decoding="async" />}
                    <span>
                      <strong>{category.name}</strong>
                      <small>{category._count.products} sản phẩm</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Resource>
      </section>

      {/* Bán chạy */}
      <Showcase title="Bán chạy" path="/shopping/best-sellers" params={{ period }} actions={
        <label className="field">
          <span className="sr-only">Thời gian bán chạy</span>
          <select value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="7">7 ngày</option>
            <option value="30">30 ngày</option>
            <option value="90">90 ngày</option>
            <option value="all">Tất cả thời gian</option>
          </select>
        </label>} />

      <NewProducts categories={categories.data ?? []} />

      {/* Banner chương trình */}
      {banners.data?.length > 1 &&
        <section className="wrap store-section" id="chuong-trinh">
          <div className="section-heading"><h2>Chương trình tại cửa hàng</h2></div>
          <ul className="banner-grid">
            {banners.data.slice(1, 3).map(banner => (
              <li key={banner.id}>
                <Link to={banner.link}>
                  <ProductImage product={{ name: banner.title, images: [{ imageUrl: banner.imageUrl }] }} loading="lazy" />
                  <strong>{banner.title}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </section>}

      {/* Đang khuyến mãi */}
      <Showcase title="Đang khuyến mãi" params={{ promo: 'true', limit: 4 }} />

      {/* Service links */}
      <section className="wrap store-section" aria-label="Dịch vụ cửa hàng">
        <div className="service-links">
          <Link to="/policies/shipping">
            <span className="service-icon"><Truck size={22} aria-hidden="true" /></span>
            <span className="service-text">
              <span>Vận chuyển</span>
              <span className="service-desc">Giao hàng toàn quốc, nhanh chóng</span>
            </span>
          </Link>
          <Link to="/policies/warranty">
            <span className="service-icon"><ShieldCheck size={22} aria-hidden="true" /></span>
            <span className="service-text">
              <span>Bảo hành</span>
              <span className="service-desc">Chính sách bảo hành chính hãng</span>
            </span>
          </Link>
          <Link to="/policies/returns">
            <span className="service-icon"><Package size={22} aria-hidden="true" /></span>
            <span className="service-text">
              <span>Đổi trả</span>
              <span className="service-desc">Đổi trả miễn phí trong 30 ngày</span>
            </span>
          </Link>
        </div>
      </section>
    </>
  )
}
