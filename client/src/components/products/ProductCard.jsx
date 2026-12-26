import { Check, GitCompareArrows, ShoppingCart, Sparkles } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { money } from '../../utils/format.js'
import ProductQuickActions from './ProductQuickActions.jsx'
import ProductImageFallback from './ProductImageFallback.jsx'
import './quick-actions.css'
import FavoriteButton from './FavoriteButton.jsx'

/* ─── ProductImage ─────────────────────────────────────────────────────────── */
export function ProductImage({ product, index = 0, ...props }) {
  const [failed, setFailed] = useState('')
  const [failedOptimization, setFailedOptimization] = useState('')
  const source = product.images?.[index]?.imageUrl
  if (!source || failed === source)
    return <ProductImageFallback product={product} />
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
export function useAddedFeedback() {
  const [added, setAdded] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  function success() {
    clearTimeout(timer.current)
    setAdded(true)
    timer.current = setTimeout(() => setAdded(false), 1600)
  }
  return [added, success]
}

export default function ProductCard({ product, compare }) {
  const [added, success] = useAddedFeedback()
  const { notify } = useStore()
  const { add, loading, pending } = useCart()
  const brand = product.brand
  const discount =
    Number(product.originalPrice) > Number(product.price)
      ? Math.round(100 * (1 - product.price / product.originalPrice))
      : 0
  const detail = '/products/' + product.slug
  const outOfStock = !product.stock

  async function addProduct() {
    try { await add(product); success() } catch (error) { notify(error.message, 'error') }
  }

  return (
    <article className="product-card">

      {/* ── Photo area (≈ 60 % of card height) ── */}
      <div className="card-media">
        <Link className="product-photo" to={detail} tabIndex={-1} aria-hidden="true">
          <ProductImage product={product} loading="lazy" />

          {/* Badges */}
          {discount > 0 && <span className="pc-badge pc-badge--discount">−{discount}%</span>}
        </Link>

        <Sparkles className="card-sparkle" aria-hidden="true" size={19} />
        <FavoriteButton product={product} compact />
        <ProductQuickActions product={product} compare={compare} />
      </div>

      <div className="product-body">
        {brand?.name && <p className="product-brand">{brand.name}</p>}
        <h3 className="pc-name"><Link to={detail}>{product.name}</Link></h3>
        <Price product={product} />
        <span className={outOfStock ? 'out-of-stock' : 'stock'}>{outOfStock ? 'Hết hàng' : 'Còn hàng'}</span>
        <div className="pc-buy">
          {product.hasVariants && product.stock > 0
            ? <Link className="solid" to={detail}
                aria-label={'Chọn biến thể cho ' + product.name}>
                <ShoppingCart size={15} /> Chọn biến thể
              </Link>
            : <button
                className="solid"
                disabled={outOfStock || loading || pending}
                onClick={addProduct}
                aria-label={'Thêm ' + product.name + ' vào giỏ'}>
                {added ? <Check size={16} /> : <ShoppingCart size={15} />}
                {added ? 'Đã thêm' : outOfStock ? 'Hết hàng' : 'Thêm vào giỏ'}
              </button>}
        </div>
        {compare && <label className="compare-choice">
          <input type="checkbox" checked={compare.checked} disabled={compare.disabled} onChange={compare.toggle} />
          <GitCompareArrows size={16} />{compare.checked ? 'Đã chọn' : 'So sánh'}<span className="sr-only">{product.name}</span>
        </label>}
      </div>
    </article>
  )
}

/* ─── ProductGrid ───────────────────────────────────────────────────────────── */
export function ProductGrid({ items, comparisonFor }) {
  return (
    <div className="product-grid">
      {items.map(product =>
        <ProductCard key={product.id} product={product} compare={comparisonFor?.(product)} />)}
    </div>
  )
}
