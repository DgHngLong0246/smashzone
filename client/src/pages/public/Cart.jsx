import { Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import CartSummary from '../../components/cart/CartSummary.jsx'
import { ConfirmButton, Empty, Loading, Page, RequestError } from '../../components/common/UI.jsx'
import { ProductImage } from '../../components/products/ProductCard.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { money, variantLabel } from '../../utils/format.js'

export default function Cart() {
  const cart = useCart()
  const { notify } = useStore()

  async function change(line, quantity) {
    try { await cart.change(line, quantity) } catch (error) { notify(error.message) }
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
              <p>{line.variant && variantLabel(line.variant) + ' · '}{money(product.price)}</p>
              {!line.available && <p className="form-error">Sản phẩm không khả dụng với số lượng này.</p>}
              <div className="quantity-control">
                <button type="button" aria-label="Giảm số lượng" disabled={cart.pending || quantity <= 1} onClick={() => change(line, quantity - 1)}>−</button>
                <span>{quantity}</span>
                <button type="button" aria-label="Tăng số lượng" disabled={cart.pending || !line.available || quantity >= Math.min(99, stock)} onClick={() => change(line, quantity + 1)}>+</button>
              </div>
            </div>
            <div className="cart-line-total"><strong>{money(quantity * product.price)}</strong>
              <ConfirmButton disabled={cart.pending} message={'Xóa ' + product.name + ' khỏi giỏ?'} onConfirm={() => change(line, 0)}><Trash2 size={16} aria-hidden="true" /> Xóa</ConfirmButton>
            </div>
          </article>
        })}
      </div><CartSummary {...cart}><Link className="solid" to="/checkout">Tiến hành đặt hàng</Link></CartSummary></div>}
  </Page>
}
