import { useState } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Resource } from '../../components/common/UI.jsx'
import { useAddedFeedback, Price, ProductGrid, ProductImage } from '../../components/products/ProductCard.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { selectedStock } from '../../services/guestCart.js'
import { saveCheckoutReview } from '../../services/cartSelection.js'
import { cartLineKey, variantLabel } from '../../utils/format.js'
import ProductReviews from './ProductReviews.jsx'
import FavoriteButton from '../../components/products/FavoriteButton.jsx'

function Related({ product }) {
  const request = useResource('/products', { category: product.categoryId, limit: 5 })
  return <Resource request={request}>{items => {
    const related = items.filter(item => item.id !== product.id).slice(0, 4)
    return related.length > 0 && <section className="store-section"><div className="section-heading"><h2>Sản phẩm liên quan</h2></div><ProductGrid items={related} /></section>
  }}</Resource>
}

export function Detail({ product, quick = false }) {
  const [added, success] = useAddedFeedback()
  const [failure, setFailure] = useState('')
  const { category, brand } = product
  const [image, setImage] = useState(0)
  const [variant, setVariant] = useState(product.variants.find(item => item.stock > 0)?.id ?? product.variants[0]?.id ?? '')
  const [quantity, setQuantity] = useState('1')
  const selectedVariant = product.variants.find(item => item.id === variant)
  const stock = selectedStock(product, variant || null)
  const shoe = category?.slug === 'giay-cau-long'
  const sizeGuide = product.specifications?.['Bảng size']
  const specs = Object.entries(product.specifications ?? {}).filter(([label]) => !shoe || label !== 'Bảng size')
  const keySpecs = specs.filter(([label, value]) => value && /trọng lượng|cân bằng|mức căng|sức căng/i.test(label))
  const { add, lines, pending, loading } = useCart()
  const { notify } = useStore()
  const navigate = useNavigate()
  const inCart = lines.find(line => line.productId === product.id && line.variantId === (variant || null))?.quantity ?? 0
  const remaining = Math.max(0, Math.min(99, stock) - inCart)
  const disabled = !remaining || pending || loading

  async function purchase(event) {
    event.preventDefault()
    setFailure('')
    const buyNow = event.nativeEvent.submitter?.value === 'buy'
    try {
      await add(product, variant || null, Number(quantity))
      success()
      setQuantity('1')
      if (buyNow) {
        const line = { product, productId: product.id, variantId: variant, variant: selectedVariant, quantity: Number(quantity), available: true }
        const selection = new URLSearchParams({ item: cartLineKey(line), quantity }).toString()
        saveCheckoutReview(selection, [line])
        navigate('/checkout?' + selection)
      }
    } catch (error) { setFailure(error.message); notify(error.message, 'error') }
  }

  const price = selectedVariant?.price ?? product.price
  const highlights = quick ? specs.filter(([key]) => !key.startsWith('Nguồn')).slice(0, 4) : keySpecs
  return <section className={quick ? 'quick-detail' : 'wrap page'}>
    {!quick && <p className="breadcrumbs"><Link to="/products">Sản phẩm</Link> / {category && <Link to={'/products/category/' + category.slug}>{category.name}</Link>}</p>}
    <div className="detail-grid">
      <div><div className="detail-photo"><ProductImage product={product} index={image} sizes="(min-width: 1024px) 45vw, 90vw" /></div>
        {product.images.length > 1 && <div className="thumbs">
          {product.images.map((item, index) => <button key={item.id} type="button" aria-pressed={image === index} aria-label={'Xem ảnh ' + (index + 1)} onClick={() => setImage(index)}><ProductImage product={product} index={index} sizes="72px" loading="lazy" /></button>)}
        </div>}
      </div>
      <div className="detail-copy">
        <p className="product-brand">{brand?.name}</p><h1>{product.name}</h1>
        <Price variantId={variant} product={{ ...product, price }} />
        {quick && Number(product.originalPrice) > price && <strong className="quick-sale">Giảm {Math.round(100 * (1 - price / product.originalPrice))}%</strong>}
        {highlights.length > 0 && <dl className="buying-specs">
          {highlights.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>}
        {product.components?.length > 0 && <div className="specs"><h2>Thành phần combo</h2><ul>
          {product.components.map(part => <li key={part.productId + ':' + part.variantId}>{part.quantity} × {part.label}</li>)}
        </ul></div>}
        <form className="panel form-stack purchase-panel" onSubmit={purchase}>
          {product.variants.length > 0 && <label className="field">{shoe ? 'Size và phiên bản' : 'Biến thể'}<select value={variant} onChange={event => { setVariant(event.target.value); setQuantity('1') }}>
            {product.variants.map(option => <option key={option.id} value={option.id}>{variantLabel(option)}{option.stock ? '' : ' (hết hàng)'}</option>)}
          </select></label>}
          <p aria-live="polite"><span className={stock ? 'stock' : 'out-of-stock'}>
            {stock ? `Còn ${stock} sản phẩm` : 'Hết hàng'}
          </span>{stock > 0 && (remaining > 0 ? ` · Có thể thêm tối đa ${remaining}` : ' · Giỏ đã đạt số lượng tối đa')}</p>
          <label className="field">Số lượng<input type="number" min="1" max={remaining || 1} required value={quantity} disabled={!remaining} onChange={event => setQuantity(event.target.value)} /></label>
          <div className="button-row"><button className="solid" disabled={disabled}>{added ? <Check size={18} /> : <ShoppingBag size={18} aria-hidden="true" />} {added ? 'Đã thêm' : 'Thêm vào giỏ'}</button>{!quick && <button className="outline" value="buy" disabled={disabled}>Mua ngay</button>}</div>
          {quick && <span role="status">{failure || (added ? 'Đã thêm vào giỏ hàng' : '')}</span>}
        </form>
        {quick ? <>
          <p className="quick-description">{product.description}</p>
          <Link className="outline" to={'/products/' + product.slug}>Xem chi tiết</Link>
        </> : <>
        <FavoriteButton product={product} />
        {product.description && <p className="whitespace-pre-line product-description">{product.description}</p>}
        {shoe && <details className="specs">
          <summary>Hướng dẫn đo chân và bảng size</summary>
          <p>Đứng trên giấy với gót sát tường, đánh dấu đầu ngón dài nhất rồi đo khoảng cách từ tường đến dấu. Đo cả hai bàn chân và dùng số đo lớn hơn để đối chiếu.</p>
          <p className="whitespace-pre-line">{sizeGuide || 'Cửa hàng chưa công bố bảng size cho mẫu này.'}</p>
          <Link to="/policies/returns">Xem chính sách đổi size</Link>
        </details>}
        {specs.length > 0 && <div className="specs"><h2>Thông số kỹ thuật</h2><dl>
          {specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl></div>}
        </>}
      </div>
    </div>
    {!quick && <Related product={product} />}
    {!quick && <ProductReviews key={product.id} productId={product.id} />}
  </section>
}

export default function ProductDetail() {
  const { slug } = useParams()
  const request = useResource('/products/' + encodeURIComponent(slug))
  return <Resource request={request}>{product => <Detail key={product.id} product={product} />}</Resource>
}
