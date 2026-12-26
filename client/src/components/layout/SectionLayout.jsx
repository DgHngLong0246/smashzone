import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, Package, ShoppingBag, Users, Grid2X2, Tags, Ticket, Star,
  Image, UserRound, Settings, Heart, MapPin, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react'

const icons = {
  admin: LayoutDashboard, products: Package, orders: ShoppingBag, users: Users,
  categories: Grid2X2, brands: Tags, coupons: Ticket, reviews: Star, banners: Image,
  account: UserRound, settings: Settings, wishlist: Heart, addresses: MapPin,
}

export default function SectionLayout({ label, links }) {
  const [compact, setCompact] = useState(false)
  const Toggle = compact ? PanelLeftOpen : PanelLeftClose
  return <div className="wrap section-layout" data-compact={compact}>
    <aside className="panel section-nav">
      <div className="sidebar-heading">
        <strong>{label}</strong>
        <button type="button" aria-label={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          aria-expanded={!compact} onClick={() => setCompact(value => !value)}><Toggle size={18} /></button>
      </div>
      <nav aria-label={label}>{links.map(([path, text]) => {
        const Icon = icons[path.split('/').at(-1)] ?? Grid2X2
        return <NavLink key={path} to={path} title={text} aria-label={text} end={path === '/admin' || path === '/account'}>
          <Icon size={17} aria-hidden="true" /><span>{text}</span>
        </NavLink>
      })}</nav>
    </aside>
    <div className="section-main"><Outlet /></div>
  </div>
}
