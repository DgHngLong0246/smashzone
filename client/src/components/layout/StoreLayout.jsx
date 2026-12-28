import { House, Package, Flame, MessageCircle, UserPlus, LayoutDashboard, ChevronDown, Menu, Search, ShoppingBag, UserRound, Heart, Zap, Sun, Moon, Store, Headphones, Phone, MapPin, Mail, Clock, Facebook, Instagram, Youtube } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { contact, policies } from '../../services/storeInfo.js'
import { catalogSearchParams } from '../../utils/catalogSearch.js'
import DecorativeBackground from './DecorativeBackground.jsx'

const hours = import.meta.env.VITE_STORE_HOURS?.trim()
const socials = [
  ['Facebook', Facebook, import.meta.env.VITE_STORE_FACEBOOK],
  ['Instagram', Instagram, import.meta.env.VITE_STORE_INSTAGRAM],
  ['YouTube', Youtube, import.meta.env.VITE_STORE_YOUTUBE],
].filter(([, , url], i, all) => url?.startsWith('https://') && URL.canParse(url) && all.findIndex(entry => entry[2] === url) === i)

const themes = [
  ['light', 'Sáng'], ['dark', 'Tối'], ['system', 'Theo hệ thống'],
]

import Notices from '../Notices.jsx'
export function ThemePicker() {
  const [preference, setPreference] = useState(() => document.documentElement.dataset.themePreference ?? 'system')
  const [isDark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const action = isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    function apply() {
      const dark = preference === 'dark' || (preference === 'system' && system.matches)
      setDark(dark)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]').content = dark ? '#0F172A' : '#F8FAFC'
    }
    apply()
    if (preference !== 'system') return
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [preference])

  function change(value) {
    document.documentElement.dataset.themePreference = value
    try { localStorage.setItem('smashzone-theme', value) } catch {}
    setPreference(value)
  }

  return <div className="theme-picker">
    <button type="button" title={action} aria-label={action} onClick={() => change(isDark ? 'light' : 'dark')}>
      {isDark ? <Sun key="sun" size={20} /> : <Moon key="moon" size={20} />}
    </button>
    <label title="Chế độ giao diện">
      <ChevronDown size={15} aria-hidden="true" />
      <select aria-label="Chế độ giao diện" value={preference} onChange={event => change(event.target.value)}>
        {themes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  </div>
}

function SearchForm() {
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 350)
    return () => clearTimeout(timer)
  }, [input])
  const suggestions = useResource(query.length >= 2 ? '/products' : null, catalogSearchParams({ q: query, limit: 4 }))
  const options = query === input.trim() ? suggestions.data ?? [] : []
  const expanded = open && options.length > 0
  const selected = expanded ? options[active] : undefined
  function clear() { setInput(''); setQuery(''); setOpen(false); setActive(-1) }
  function search(event) {
    event.preventDefault()
    const q = input.trim()
    clear()
    navigate(selected ? '/products/' + selected.slug : q ? `/products?${new URLSearchParams({ q })}` : '/products/all')
  }

  function searchKeys(event) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setActive(-1)
    }
    if (!options.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    setOpen(true)
    setActive(index => index < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
  }

  return (
    <form role="search" onSubmit={search} className="search"
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1) } }}>
      <input name="q" type="search" value={input} maxLength={150} role="combobox" autoComplete="off"
        aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? 'header-search-options' : undefined}
        aria-activedescendant={selected ? 'header-search-' + selected.id : undefined}
        onFocus={() => setOpen(true)}
        onChange={event => { setInput(event.target.value); setActive(-1); setOpen(true) }}
        onKeyDown={searchKeys}
        placeholder="Tìm vợt, giày, phụ kiện…" aria-label="Tìm sản phẩm" />
      <button aria-label="Tìm kiếm"><Search size={16} aria-hidden="true" /></button>
      {expanded &&
        <ul id="header-search-options" role="listbox" className="search-suggestions" aria-label="Sản phẩm gợi ý">
          {options.map((product, index) =>
            <li key={product.id} id={'header-search-' + product.id} role="option" aria-selected={active === index}>
              <Link to={'/products/' + product.slug} tabIndex={-1}
                onMouseDown={event => event.preventDefault()} onClick={clear}>{product.name}</Link>
            </li>)}
        </ul>}
    </form>
  )
}

export default function StoreLayout() {
  const { user } = useAuth()
  const { count, added } = useCart()
  const { pathname } = useLocation()
  const offers = useResource(pathname === '/offers' ? '/offers' :
    (pathname === '/' || /^\/(products|categories|account\/wishlist)/.test(pathname)) ? '/offers?compact=1' : null)
  const categories = useResource('/categories', { limit: 100 }, true)
  const payments = useResource('/payments/methods')
  const menu = useRef(null)
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  const navigation = (
    <nav aria-label="Điều hướng chính"
      onClick={event => { if (event.target.closest('a')) menu.current?.close() }}>
      <NavLink to="/"><House size={17} />Trang chủ</NavLink>
      <details className="category-menu" key={pathname}>
        <summary className={/^\/(products|categories)(\/|$)/.test(pathname) ? 'current' : undefined}><Package size={17} />Sản phẩm <ChevronDown size={14} aria-hidden="true" /></summary>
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
      <NavLink to="/offers"><Flame size={17} />Khuyến mãi</NavLink>
      <NavLink to="/contact"><MessageCircle size={17} />Liên hệ</NavLink>
    </nav>
  )

  return (
    <>
      <DecorativeBackground quiet={pathname.startsWith('/admin')} />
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
              <button type="button" className="mobile-menu-close" aria-label="Đóng menu" onClick={() => menu.current.close()}>✕</button>
            </div>
            {navigation}
            <nav aria-label="Tài khoản">
              {user?.role === 'ADMIN' && <Link to="/admin" onClick={() => menu.current.close()}><LayoutDashboard size={17} />Quản trị</Link>}
              {user ? <Link to="/account/wishlist" onClick={() => menu.current.close()}><Heart size={17} />Sản phẩm yêu thích</Link>
                : <Link to="/register" onClick={() => menu.current.close()}><UserPlus size={17} />Đăng ký</Link>}
            </nav>
          </dialog>

          {/* Search */}
          <SearchForm />

          {/* Actions */}
          <div className="actions">
            {user && <Notices/>}
            <ThemePicker />
            {user ? <>
              {user.role === 'ADMIN' && <Link to="/admin" className="solid" style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}><LayoutDashboard size={17} />Quản trị</Link>}
              <Link to="/account" aria-label="Tài khoản"><UserRound size={20} aria-hidden="true" /></Link>
              <Link to="/account/wishlist" aria-label="Yêu thích"><Heart size={19} aria-hidden="true" /></Link>
            </> : <>
              <Link to="/login" className="btn-login" aria-label="Đăng nhập">
                <UserRound className="mobile-login-icon" size={20} aria-hidden="true" /><span>Đăng nhập</span>
              </Link>
              <Link to="/register" className="btn-register"><UserPlus size={17} />Đăng ký</Link>
            </>}
            <Link to="/cart" className="cart-icon" aria-label={`Giỏ hàng, ${count} sản phẩm`}>
              <ShoppingBag className={added ? 'cart-added' : undefined} key={added} size={21} aria-hidden="true" />
              {count > 0 && <span key={added}>{count}</span>}
            </Link>
          </div>
        </div>
      </header>

      <main className="grow"><Outlet context={{ categories, offers }} /></main>

      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-top">
            {/* Brand + desc */}
            <div className="footer-brand">
              <Link to="/" className="brand">
                <span className="brand-icon"><Zap size={14} aria-hidden="true" /></span>
                Smash<span>Zone</span>
              </Link>
              <p>Vợt, giày và phụ kiện cầu lông cho người mới tập đến người chơi thi đấu.</p>
              {socials.length > 0 && <div className="footer-social">{socials.map(([name, Icon, url]) =>
                <a key={name} href={url} aria-label={name}><Icon size={18} /></a>)}</div>}
            </div>

            {/* Quick links */}
            <div className="footer-col">
              <h2><Store size={17} aria-hidden="true" />Cửa hàng</h2>
              <nav aria-label="Cửa hàng">
                <Link to="/products/all">Tất cả sản phẩm</Link>
                <Link to="/products">Danh mục sản phẩm</Link>
                <Link to="/offers">Khuyến mãi</Link>
                <Link to="/brands">Thương hiệu</Link>
                <Link to="/about">Giới thiệu</Link>
              </nav>
            </div>

            {/* Policies */}
            <div className="footer-col">
              <h2><Headphones size={17} aria-hidden="true" />Hỗ trợ khách hàng</h2>
              <nav aria-label="Hỗ trợ khách hàng">
                {['shipping', 'returns', 'warranty', 'privacy', 'payment'].map(slug =>
                  <Link key={slug} to={'/policies/' + slug}>{policies[slug].label}</Link>)}
                <Link to="/track-order">Tra cứu đơn hàng</Link>
              </nav>
            </div>

            {/* Contact */}
            <div className="footer-col">
              <h2><MessageCircle size={17} aria-hidden="true" />Liên hệ</h2>
              <nav aria-label="Liên hệ">
                {contact.address && <span><MapPin size={16} />{contact.address}</span>}
                {contact.phone && <a href={'tel:' + contact.phone}><Phone size={16} />Hotline {contact.phone}</a>}
                {contact.email && <a href={'mailto:' + contact.email}><Mail size={16} />{contact.email}</a>}
                {hours && <span><Clock size={16} />{hours}</span>}
                <Link to="/contact">Liên hệ chúng tôi</Link>
              </nav>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} SmashZone. Bảo lưu mọi quyền.</span>
            <span>{['COD', payments.data?.vnpay && 'VNPAY', payments.data?.vietqr && 'VietQR'].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
      </footer>
    </>
  )
}
