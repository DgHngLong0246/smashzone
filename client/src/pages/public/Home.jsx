import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Grid3X3, LayoutGrid, Sparkles, Flame, Zap, Package, ShieldCheck, Truck } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { Empty, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { policies } from '../../services/storeInfo.js'
import { freeShippingMinimum, money } from '../../utils/format.js'
import { Shuttle } from '../../components/layout/DecorativeBackground.jsx'

function SectionTitle({ icon: Icon, children, id }) {
  return <h2 className="store-title" id={id}><span><Icon size={23} aria-hidden="true" /></span>{children}</h2>
}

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
        {!banner && <svg className="hero-flight" viewBox="0 0 250 200" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="M4 195Q66 84 184 57M39 178Q99 86 180 64" strokeDasharray="5 7" />
          <g transform="translate(164 22) scale(.72) rotate(25 50 50)" strokeWidth="4"><Shuttle /></g>
          <path fill="currentColor" d="M115 28q0 16 16 16-16 0-16 16 0-16-16-16 16 0 16-16M184 116q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10" />
        </svg>}
        <div className="home-hero-copy">
          <span className="hero-kicker">SmashZone Badminton</span>
          <h1 key={banner?.id}>{banner?.title ?? <>Trang bị cho<br /><em>trận đấu</em> tiếp theo</>}</h1>
          {!banner && <p>Vợt, giày và phụ kiện cầu lông cho từng lối chơi.</p>}
          <Link className="cta" to={banner?.link ?? '/products'}>
            {banner ? 'Xem chương trình' : 'Khám phá sản phẩm'}
            <ArrowRight size={18} aria-hidden="true" />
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
            : <img src="/images/hero-1280.webp" srcSet="/images/hero-720.webp 720w, /images/hero-1280.webp 1280w" sizes="(max-width: 760px) 100vw, 65vw" alt="" fetchPriority="high" />}
        </div>
      </div>
    </section>
  )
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
  const banners = useResource('/shopping/banners')
  const [period, setPeriod] = useState('30')

  return (
    <>
      {/* Hero */}
      <Hero banners={banners.data ?? []} />

      <section className="wrap store-section home-categories" aria-labelledby="home-categories-title">
        <div className="section-heading">
          <SectionTitle icon={LayoutGrid} id="home-categories-title">Mua theo danh mục</SectionTitle>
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

      {/* Banner chương trình */}
      {banners.data?.length > 1 &&
        <section className="wrap store-section" id="chuong-trinh">
          <div className="section-heading"><SectionTitle icon={Sparkles}>Chương trình tại cửa hàng</SectionTitle></div>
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
