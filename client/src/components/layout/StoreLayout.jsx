import { Search, ShoppingBag, UserRound, Zap } from 'lucide-react'
import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useCart } from '../../contexts/CartContext.jsx'

const links = [
  ['/', 'Trang chủ'], ['/products', 'Sản phẩm'], ['/brands', 'Thương hiệu'],
  ['/about', 'Giới thiệu'], ['/contact', 'Liên hệ'],
]

function SearchForm() {
  const navigate = useNavigate()
  function search(event) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('q').trim()
    navigate(query ? `/products?${new URLSearchParams({ q: query })}` : '/products')
  }

  return (
    <form role="search" onSubmit={search} className="search">
      <input name="q" type="search" placeholder="Tìm vợt, giày, phụ kiện…" aria-label="Tìm sản phẩm" />
      <button aria-label="Tìm kiếm"><Search size={19} aria-hidden="true" /></button>
    </form>
  )
}

export default function StoreLayout() {
  const { user } = useAuth()
  const { count } = useCart()
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          <Link to="/" className="brand"><Zap size={25} aria-hidden="true" /> Smash<span>Zone</span></Link>
          <nav aria-label="Điều hướng chính">
            {links.map(([path, label]) => <NavLink key={path} to={path}>{label}</NavLink>)}
          </nav>
          <SearchForm />
          <div className="actions">
            {user ? <>
              {user.role === 'ADMIN' && <Link to="/admin">Quản trị</Link>}
              <Link to="/account" aria-label="Tài khoản"><UserRound size={21} aria-hidden="true" /></Link>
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
          <Link to="/contact">Liên hệ</Link>
        </div>
      </footer>
    </>
  )
}
