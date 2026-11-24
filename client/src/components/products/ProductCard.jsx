import { ImageOff, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { money } from '../../utils/format.js'

export function ProductImage({ product, index = 0, ...props }) {
  const [failed, setFailed] = useState('')
  const [failedOptimization, setFailedOptimization] = useState('')
  const source = product.images?.[index]?.imageUrl
  if (!source || failed === source) return <span className="image-placeholder" role="img" aria-label={'Chưa có ảnh cho ' + product.name}><ImageOff size={26} /></span>
  const cloud = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/v\d+\//i.test(source) && failedOptimization !== source
  if (cloud) {
    const transform = width => source.replace('/image/upload/', '/image/upload/f_auto,q_auto,c_limit,w_' + width + '/')
    return <img {...props} src={transform(640)}
      srcSet={[240, 400, 640, 960].map(width => transform(width) + ' ' + width + 'w').join(', ')}
      sizes={props.sizes ?? '(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw'}
      alt={product.name} onError={() => setFailedOptimization(source)} />
  }
  return <img {...props} src={source} alt={product.name} onError={() => setFailed(source)} />
}

export function Price({ product }) {
  return <div className="price"><strong>{money(product.price)}</strong>
    {Number(product.originalPrice) > Number(product.price) && <del>{money(product.originalPrice)}</del>}
  </div>
}

export default function ProductCard({ product, extra }) {
  const { notify } = useStore()
  const { add, loading, pending } = useCart()
  const brand = product.brand
  const discount = Number(product.originalPrice) > Number(product.price) ? Math.round(100 * (1 - product.price / product.originalPrice)) : 0
  const detail = '/products/' + product.slug

  async function addProduct() {
    try { await add(product) } catch (error) { notify(error.message) }
  }

  return <article className="product-card">
    <Link className="product-photo" to={detail}>
      <ProductImage product={product} loading="lazy" />
      {discount > 0 && <span className="discount">−{discount}%</span>}
    </Link>
    <div className="product-body">
      <p className="product-brand">{brand?.name}</p>
      <h3><Link to={detail}>{product.name}</Link></h3>
      <Price product={product} />
      <span className={product.stock ? 'stock' : 'out-of-stock'}>{product.stock ? 'Còn hàng' : 'Hết hàng'}</span>
      <div className="product-actions">
        <Link to={detail}>Xem chi tiết</Link>
        {product.hasVariants && product.stock > 0
          ? <Link className="bag-button" to={detail} aria-label={'Chọn biến thể cho ' + product.name}><ShoppingBag size={18} /></Link>
          : <button className="bag-button" disabled={!product.stock || loading || pending} onClick={addProduct} aria-label={'Thêm ' + product.name + ' vào giỏ'}><ShoppingBag size={18} /></button>}
      </div>
      {extra}
    </div>
  </article>
}

export function ProductGrid({ items, renderExtra }) {
  return <div className="product-grid">{items.map(product => <ProductCard key={product.id} product={product} extra={renderExtra?.(product)} />)}</div>
}
