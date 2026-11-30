import { Heart, ImageOff, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { money } from '../../utils/format.js'

/* ─── ProductImage ─────────────────────────────────────────────────────────── */
export function ProductImage({ product, index = 0, ...props }) {
  const [failed, setFailed] = useState('')
  const [failedOptimization, setFailedOptimization] = useState('')
  const source = product.images?.[index]?.imageUrl
  if (!source || failed === source)
    return (
      <span className="image-placeholder" role="img" aria-label={'Chưa có ảnh cho ' + product.name}>
        <ImageOff size={28} />
      </span>
    )
  const cloud =
    /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/v\d+\//i.test(source) &&
    failedOptimization !== source
  if (cloud) {
    const transform = width =>
      source.replace('/image/upload/', '/image/upload/f_auto,q_auto,c_limit,w_' + width + '/')
    return (
      <img {...props}
        src={transform(640)}
        srcSet={[240, 400, 640, 960].map(w => `${transform(w)} ${w}w`).join(', ')}
        sizes={props.sizes ?? '(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw'}
        alt={product.name}
        onError={() => setFailedOptimization(source)} />
    )
  }
  return <img {...props} src={source} alt={product.name} onError={() => setFailed(source)} />
}

/* ─── Price ─────────────────────────────────────────────────────────────────── */
export function Price({ product }) {
  return (
    <div className="price">
      <strong>{money(product.price)}{product.category?.slug === 'cau-long' && ' / ống'}</strong>
      {Number(product.originalPrice) > Number(product.price) &&
        <del>{money(product.originalPrice)}</del>}
    </div>
  )
}

/* ─── ProductCard ───────────────────────────────────────────────────────────── */
export default function ProductCard({ product, extra }) {
  const { notify } = useStore()
  const { add, loading, pending } = useCart()
  const [wishlisted, setWishlisted] = useState(false)
  const brand = product.brand
  const discount =
    Number(product.originalPrice) > Number(product.price)
      ? Math.round(100 * (1 - product.price / product.originalPrice))
      : 0
  const detail = '/products/' + product.slug
  const outOfStock = !product.stock

  async function addProduct(e) {
    e.preventDefault()
    try { await add(product) } catch (error) { notify(error.message) }
  }

  return (
    <article className="product-card">

      {/* ── Photo area (≈ 60 % of card height) ── */}
      <Link className="product-photo" to={detail} tabIndex={-1} aria-hidden="true">
        <ProductImage product={product} loading="lazy" />

        {/* Badges */}
        {discount > 0 && <span className="pc-badge pc-badge--discount">−{discount}%</span>}
        {outOfStock   && <span className="pc-badge pc-badge--sold-out">Hết hàng</span>}

        {/* Wishlist (top-right) */}
        <button
          type="button"
          className={'pc-wishlist' + (wishlisted ? ' pc-wishlist--active' : '')}
          aria-label={wishlisted ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
          onClick={e => { e.preventDefault(); setWishlisted(v => !v) }}>
          <Heart size={15} />
        </button>

        {/* Add-to-cart overlay — slides up on hover */}
        <div className="pc-overlay">
          {product.hasVariants && product.stock > 0
            ? <Link className="pc-overlay__btn" to={detail}
                aria-label={'Chọn biến thể cho ' + product.name}>
                <ShoppingBag size={15} /> Chọn biến thể
              </Link>
            : <button
                className="pc-overlay__btn"
                disabled={outOfStock || loading || pending}
                onClick={addProduct}
                aria-label={'Thêm ' + product.name + ' vào giỏ'}>
                <ShoppingBag size={15} />
                {outOfStock ? 'Hết hàng' : 'Thêm vào giỏ'}
              </button>}
        </div>
      </Link>

      {/* ── Info area (≈ 40 % of card height) ── */}
      <div className="product-body">
        {brand?.name && <p className="product-brand">{brand.name}</p>}

        <h3 className="pc-name">
          <Link to={detail}>{product.name}</Link>
        </h3>

        <Price product={product} />

        <div className="pc-footer">
          <span className={outOfStock ? 'out-of-stock' : 'stock'}>
            {outOfStock ? 'Hết hàng' : 'Còn hàng'}
          </span>
          <Link className="pc-detail-link" to={detail}>Xem chi tiết →</Link>
        </div>

        {extra}
      </div>
    </article>
  )
}

/* ─── ProductGrid ───────────────────────────────────────────────────────────── */
export function ProductGrid({ items, renderExtra }) {
  return (
    <div className="product-grid">
      {items.map(product =>
        <ProductCard key={product.id} product={product} extra={renderExtra?.(product)} />)}
    </div>
  )
}
