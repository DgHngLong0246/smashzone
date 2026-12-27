import { usePromotion } from '../../hooks/usePromotion.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import CartSummary from '../../components/cart/CartSummary.jsx'
import { ConfirmButton, Empty, Loading, Page, RequestError } from '../../components/common/UI.jsx'
import { ProductImage } from '../../components/products/ProductCard.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { cartLineKey, checkoutTotals, money, unitPrice, variantLabel } from '../../utils/format.js'
import { saveCheckoutReview } from '../../services/cartSelection.js'

export default function Cart() {
  const cart = useCart()
  const { notify } = useStore()
  const selected = cart.lines.filter(line => !cart.excluded.includes(cartLineKey(line)))
  const promo = usePromotion(selected, Boolean(useAuth().user))
  const selection = new URLSearchParams(selected.map(line => ['item', cartLineKey(line)])).toString()

  async function change(line, quantity) {
    try { await cart.change(line, quantity) } catch (error) { notify(error.message, 'error') }
  }
  if (cart.loading) return <Loading />
  if (cart.error) return <Page title="Giỏ hàng"><RequestError error={cart.error} retry={cart.refresh} /></Page>

  return <Page title="Giỏ hàng">
    {!cart.lines.length ? <Empty title="Giỏ hàng đang trống"><Link className="solid" to="/products">Xem sản phẩm</Link></Empty>
      : <div className="checkout-grid"><div className="panel cart-lines">
        {cart.lines.map(line => {
          const { product, quantity } = line
          const stock = line.variant?.stock ?? product.stock
          return <article className="cart-line" key={line.id}>
            <Link to={'/products/' + product.slug}><ProductImage product={product} /></Link>
            <div><h2><Link to={'/products/' + product.slug}>{product.name}</Link></h2>
              <label className="cart-selection"><input type="checkbox" checked={!cart.excluded.includes(cartLineKey(line))}
                onChange={event => cart.setIncluded(line, event.target.checked)} /> Thanh toán sản phẩm này</label>
              <p>{line.variant && variantLabel(line.variant) + ' · '}{money(unitPrice(line))}</p>
              {!line.available && <p className="form-error">Sản phẩm không khả dụng với số lượng này.</p>}
              <div className="quantity-control">
                <button type="button" aria-label="Giảm số lượng" disabled={cart.pending || quantity <= 1} onClick={() => change(line, quantity - 1)}>−</button>
                <span>{quantity}</span>
                <button type="button" aria-label="Tăng số lượng" disabled={cart.pending || !line.available || quantity >= Math.min(99, stock)} onClick={() => change(line, quantity + 1)}>+</button>
              </div>
            </div>
            <div className="cart-line-total"><strong>{money(quantity * unitPrice(line))}</strong>
              <ConfirmButton disabled={cart.pending} message={'Xóa ' + product.name + ' khỏi giỏ?'} onConfirm={() => change(line, 0)}><Trash2 size={16} aria-hidden="true" /> Xóa</ConfirmButton>
            </div>
          </article>
        })}
      </div><CartSummary {...(promo.data ?? checkoutTotals(selected))}>
        {promo.best && <button className="outline" onClick={() => promo.apply('SZ-BEST')}>Áp dụng mã tốt nhất · {promo.best.couponCode} (−{money(promo.best.discount)})</button>}
        {promo.pending && <p role="status">Đang tính lại ưu đãi…</p>}
        {promo.error && <p role="alert">{promo.error}</p>}
        {promo.code && <button className="outline" onClick={() => promo.apply('')}>Bỏ mã {promo.data?.couponCode}</button>}
        {!selected.length
        ? <p>Chọn sản phẩm cần thanh toán.</p>
        : selected.some(line => !line.available) ? <p>Điều chỉnh hoặc bỏ chọn sản phẩm không khả dụng để tiếp tục.</p>
          : <Link className="cta" to={'/checkout?' + selection}
              onClick={() => saveCheckoutReview(selection, selected)}>Tiến hành đặt hàng</Link>}</CartSummary></div>}
  </Page>
}
