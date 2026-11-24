import { ChevronDown, Menu, Search, ShoppingBag, UserRound, Heart, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { policies } from '../../services/storeInfo.js'

const links = [
  ['/brands', 'Thương hiệu'], ['/about', 'Giới thiệu'], ['/contact', 'Liên hệ'],
]

function SearchForm() {
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 350)
    return () => clearTimeout(timer)
  }, [input])
  const suggestions = useResource(query.length >= 2 ? '/products' : null, { q: query, limit: 4 })
  function search(event) {
    event.preventDefault()
    const q = new FormData(event.currentTarget).get('q').trim()
    setInput(''); setQuery('')
    navigate(q ? `/products?${new URLSearchParams({ q })}` : '/products')
  }

  return (
    <form role="search" onSubmit={search} className="search">
      <input name="q" type="search" value={input} maxLength={150}
        onChange={event => setInput(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') { setInput(''); setQuery('') } }}
        placeholder="Tìm vợt, giày, phụ kiện…" aria-label="Tìm sản phẩm" />
      <button aria-label="Tìm kiếm"><Search size={16} aria-hidden="true" /></button>
      {query === input.trim() && suggestions.data?.length > 0 &&
        <ul className="search-suggestions" aria-label="Sản phẩm gợi ý">
          {suggestions.data.map(product =>
            <li key={product.id}>
              <Link to={'/products/' + product.slug}
                onClick={() => { setInput(''); setQuery('') }}>{product.name}</Link>
            </li>)}
        </ul>}
    </form>
  )
}

export default function StoreLayout() {
  const { user } = useAuth()
  const { count } = useCart()
  const { pathname, search } = useLocation()
  const categories = useResource('/categories', { limit: 100 }, true)
  const menu = useRef(null)
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  const navigation = (
    <nav aria-label="Điều hướng chính"
      onClick={event => { if (event.target.closest('a')) menu.current?.close() }}>
      <NavLink to="/">Trang chủ</NavLink>
      <details className="category-menu" key={pathname}>
        <summary>Sản phẩm <ChevronDown size={14} aria-hidden="true" /></summary>
        <ul>
          <li><Link to="/products" onClick={event => { event.currentTarget.closest('details').open = false }}>Khám phá danh mục</Link></li>
          {categories.data?.map(category =>
            <li key={category.id}>
              <Link to={'/products/category/' + category.slug}
                onClick={event => { event.currentTarget.closest('details').open = false }}>
                {category.name}
              </Link>
            </li>)}
        </ul>
      </details>
      <Link to="/products?promo=true"
        aria-current={pathname === '/products' && new URLSearchParams(search).get('promo') === 'true' ? 'page' : undefined}>
        Khuyến mãi
      </Link>
      {links.map(([path, label]) => <NavLink key={path} to={path}>{label}</NavLink>)}
    </nav>
  )

  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          {/* Mobile trigger */}
          <button type="button" className="mobile-menu-trigger" aria-label="Mở menu"
            onClick={() => menu.current.showModal()}>
            <Menu size={22} />
          </button>

          {/* Logo */}
          <Link to="/" className="brand">
            <span className="brand-icon"><Zap size={16} aria-hidden="true" /></span>
            Smash<span>Zone</span>
          </Link>

          {/* Desktop nav */}
          <div className="desktop-nav">{navigation}</div>

          {/* Mobile drawer */}
          <dialog ref={menu} className="mobile-menu" aria-label="Menu cửa hàng">
            <div className="mobile-menu-header">
              <Link to="/" className="brand" onClick={() => menu.current.close()}>
                <span className="brand-icon"><Zap size={14} aria-hidden="true" /></span>
                Smash<span>Zone</span>
              </Link>
              <button type="button" className="mobile-menu-close" onClick={() => menu.current.close()}>✕</button>
            </div>
            {navigation}
          </dialog>

          {/* Search */}
          <SearchForm />

          {/* Actions */}
          <div className="actions">
            {user ? <>
              {user.role === 'ADMIN' && <Link to="/admin" className="solid" style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}>Quản trị</Link>}
              <Link to="/account" aria-label="Tài khoản"><UserRound size={20} aria-hidden="true" /></Link>
              <Link to="/account/wishlist" aria-label="Yêu thích"><Heart size={19} aria-hidden="true" /></Link>
            </> : <>
              <Link to="/login" className="btn-login">Đăng nhập</Link>
              <Link to="/register" className="btn-register">Đăng ký</Link>
            </>}
            <Link to="/cart" className="cart-icon" aria-label={`Giỏ hàng, ${count} sản phẩm`}>
              <ShoppingBag size={21} aria-hidden="true" />
              {count > 0 && <span>{count}</span>}
            </Link>
          </div>
        </div>
      </header>

      <main className="grow"><Outlet /></main>

      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-top">
            {/* Brand + desc */}
            <div className="footer-brand">
              <Link to="/" className="brand">
                <span className="brand-icon"><Zap size={14} aria-hidden="true" /></span>
                Smash<span>Zone</span>
              </Link>
              <p>Cửa hàng dụng cụ cầu lông uy tín — vợt, giày và phụ kiện cho mọi lối chơi.</p>
              <div className="footer-social">
                <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook">fb</a>
                <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram">ig</a>
              </div>
            </div>

            {/* Quick links */}
            <div className="footer-col">
              <h4>Cửa hàng</h4>
              <nav>
                <Link to="/products">Tất cả sản phẩm</Link>
                <Link to="/products?promo=true">Khuyến mãi</Link>
                <Link to="/brands">Thương hiệu</Link>
                {links.map(([path, label]) => <Link key={path} to={path}>{label}</Link>)}
              </nav>
            </div>

            {/* Policies */}
            <div className="footer-col">
              <h4>Chính sách</h4>
              <nav>
                {Object.entries(policies).map(([slug, policy]) =>
                  <Link key={slug} to={'/policies/' + slug}>{policy.label}</Link>)}
              </nav>
            </div>

            {/* Contact */}
            <div className="footer-col">
              <h4>Liên hệ</h4>
              <nav>
                <Link to="/contact">Liên hệ chúng tôi</Link>
                <a href="mailto:support@smashzone.vn">support@smashzone.vn</a>
                <a href="tel:1900xxxx">1900 xxxx</a>
              </nav>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} SmashZone. Bảo lưu mọi quyền.</span>
            <span>Thanh toán an toàn · VNPAY</span>
          </div>
        </div>
      </footer>
    </>
  )
}
