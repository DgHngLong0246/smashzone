import { Heart } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useWishlist } from '../../contexts/WishlistContext.jsx'

export default function FavoriteButton({ product, compact = false }) {
  const { user, loading } = useAuth()
  const { ids, pending, request, toggle } = useWishlist()
  const { pathname, search, hash } = useLocation()
  const saved = ids.has(product.id)
  const label = saved ? 'Bỏ yêu thích' : 'Lưu yêu thích'
  const className = compact ? 'pc-wishlist' + (saved ? ' pc-wishlist--active' : '') : 'outline'
  const icon = <Heart size={17} aria-hidden="true" />

  if (!user && !loading) return <Link to="/login" className={className} title={label}
    state={{ from: pathname + search + hash }} aria-label={'Đăng nhập để lưu ' + product.name + ' vào yêu thích'}>
    {compact ? icon : 'Đăng nhập để lưu yêu thích'}
  </Link>

  if (request.error) return <button type="button" className={className} title={label} onClick={request.reload}
    aria-label="Thử tải lại danh sách yêu thích">{compact ? icon : 'Thử tải lại danh sách yêu thích'}</button>

  return <button type="button" className={className} title={label} aria-pressed={saved}
    aria-label={label + ' ' + product.name} disabled={loading || request.loading || pending}
    onClick={() => toggle(product.id)}>{icon}{!compact && label}</button>
}
