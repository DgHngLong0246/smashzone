import { ChevronDown, Heart, Menu, Search, ShoppingBag, UserRound, Zap } from 'lucide-react'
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
    const query = new FormData(event.currentTarget).get('q').trim()
    setInput('')
    setQuery('')
    navigate(query ? `/products?${new URLSearchParams({ q: query })}` : '/products')
  }

  return (
    <form role="search" onSubmit={search} className="search">
      <input name="q" type="search" value={input} maxLength={150} onChange={event => setInput(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') { setInput(''); setQuery('') } }}
        placeholder="Tìm vợt, giày, phụ kiện…" aria-label="Tìm sản phẩm" />
      <button aria-label="Tìm kiếm"><Search size={19} aria-hidden="true" /></button>
      {query === input.trim() && suggestions.data?.length > 0 && <ul className="search-suggestions" aria-label="Sản phẩm gợi ý">
        {suggestions.data.map(product => <li key={product.id}><Link to={'/products/' + product.slug}
          onClick={() => { setInput(''); setQuery('') }}>{product.name}</Link></li>)}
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
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const navigation = <nav aria-label="Điều hướng chính" onClick={event => { if (event.target.closest('a')) menu.current?.close() }}>
            <NavLink to="/">Trang chủ</NavLink>
            <details className="category-menu" key={pathname}>
              <summary>Sản phẩm <ChevronDown size={15} aria-hidden="true" /></summary>
              <ul>
                <li><Link to="/products" onClick={event => { event.currentTarget.closest('details').open = false }}>Khám phá danh mục</Link></li>
                {categories.data?.map(category => <li key={category.id}>
                  <Link to={'/products/category/' + category.slug} onClick={event => { event.currentTarget.closest('details').open = false }}>{category.name}</Link>
                </li>)}
              </ul>
            </details>
            <Link to="/products?promo=true" aria-current={pathname === '/products' && new URLSearchParams(search).get('promo') === 'true' ? 'page' : undefined}>Khuyến mãi</Link>
            {links.map(([path, label]) => <NavLink key={path} to={path}>{label}</NavLink>)}
          </nav>
  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          <button type="button" className="mobile-menu-trigger" aria-label="Mở menu" onClick={() => menu.current.showModal()}><Menu /></button>
          <Link to="/" className="brand"><Zap size={25} aria-hidden="true" /> Smash<span>Zone</span></Link>
          <div className="desktop-nav">{navigation}</div>
          <dialog ref={menu} className="mobile-menu" aria-label="Menu cửa hàng">
            <button type="button" className="outline" onClick={() => menu.current.close()}>Đóng menu</button>
            {navigation}
          </dialog>
          <SearchForm />
          <div className="actions">
            {user ? <>
              {user.role === 'ADMIN' && <Link to="/admin">Quản trị</Link>}
              <Link to="/account" aria-label="Tài khoản"><UserRound size={21} aria-hidden="true" /></Link>
              <Link to="/account/wishlist" aria-label="Yêu thích"><Heart size={20} aria-hidden="true" /></Link>
            </> : <><Link to="/login">Đăng nhập</Link><Link to="/register">Đăng ký</Link></>}
            <Link to="/cart" className="cart-icon" aria-label={`Giỏ hàng, ${count} sản phẩm`}>
              <ShoppingBag size={22} aria-hidden="true" />{count > 0 && <span>{count}</span>}
            </Link>
          </div>
        </div>
      </header>
      <main className="grow"><Outlet /></main>
      <footer className="site-footer">
        <div className="wrap footer-row">
          <Link to="/" className="brand">Smash<span>Zone</span></Link>
          <p>Cửa hàng dụng cụ cầu lông</p>
          <nav className="footer-links" aria-label="Thông tin cửa hàng">
            <Link to="/about">Giới thiệu</Link><Link to="/contact">Liên hệ</Link>
            {Object.entries(policies).map(([slug, policy]) => <Link key={slug} to={'/policies/' + slug}>{policy.label}</Link>)}
          </nav>
        </div>
      </footer>
    </>
  )
}
