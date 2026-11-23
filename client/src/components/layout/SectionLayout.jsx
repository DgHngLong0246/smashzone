import { NavLink, Outlet } from 'react-router-dom'

export default function SectionLayout({ label, links }) {
  return <div className="wrap section-layout">
    <aside className="panel section-nav">
      <strong>{label}</strong>
      <nav aria-label={label}>{links.map(([path, text]) => <NavLink key={path} to={path} end={path === '/admin' || path === '/account'}>{text}</NavLink>)}</nav>
    </aside>
    <div className="section-main"><Outlet /></div>
  </div>
}
