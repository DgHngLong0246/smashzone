import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import CartSummary from '../../components/cart/CartSummary.jsx'
import { Empty, Field, Loading, Page, RequestError } from '../../components/common/UI.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { applyFormError } from '../../services/api.js'
import { money, variantLabel } from '../../utils/format.js'

const schema = z.object({
  recipientName: z.string().trim().min(2, 'Nhập họ tên người nhận.').max(100),
  phone: z.string().trim().regex(/^(?:0|\+84)[0-9]{9}$/, 'Nhập số điện thoại Việt Nam hợp lệ.'),
  shippingAddress: z.string().trim().min(5, 'Nhập địa chỉ giao hàng.').max(200),
  province: z.string().trim().min(2, 'Nhập tỉnh hoặc thành phố.').max(100),
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự.'),
})

export default function Checkout() {
  const { user } = useAuth()
  const { notify } = useStore()
  const cart = useCart()
  const navigate = useNavigate()
  const form = useForm({
    resolver: zodResolver(schema), defaultValues: { recipientName: user.name, phone: user.phone ?? '', note: '' },
  })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = form
  const canOrder = cart.lines.every(line => line.available)

  async function submit(values) {
    try {
      const order = await cart.checkout({ ...values, paymentMethod: 'COD' })
      notify('Đã đặt hàng. Mã đơn ' + order.orderCode)
      navigate('/account/orders/' + order.id, { replace: true })
    } catch (error) {
      applyFormError(form, error)
      if (error.status === 409) cart.refresh()
    }
  }

  if (cart.loading) return <Loading />
  if (cart.error) return <Page title="Đặt hàng"><RequestError error={cart.error} retry={cart.refresh} /></Page>
  return <Page title="Đặt hàng">
    {!cart.lines.length ? <Empty title="Giỏ hàng đang trống"><Link className="solid" to="/products">Xem sản phẩm</Link></Empty>
      : <div className="checkout-grid">
        <form className="panel form-stack" onSubmit={handleSubmit(submit)} noValidate>
          <h2>Thông tin giao hàng</h2>
          <Field label="Họ tên" error={errors.recipientName}><input autoComplete="name" {...register('recipientName')} /></Field>
          <Field label="Số điện thoại" error={errors.phone}><input type="tel" autoComplete="tel" {...register('phone')} /></Field>
          <Field label="Địa chỉ" error={errors.shippingAddress}><input autoComplete="street-address" {...register('shippingAddress')} /></Field>
          <Field label="Tỉnh/thành phố" error={errors.province}><input autoComplete="address-level1" {...register('province')} /></Field>
          <Field label="Ghi chú" error={errors.note}><textarea rows="3" {...register('note')} /></Field>
          <div className="payment"><strong>Thanh toán khi nhận hàng (COD)</strong></div>
          {!canOrder && <p className="form-error">Vui lòng điều chỉnh những mặt hàng không khả dụng trong giỏ.</p>}
          {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
          <button className="solid" disabled={!canOrder || isSubmitting || cart.pending}>{isSubmitting ? 'Đang đặt hàng…' : 'Đặt hàng'}</button>
        </form>
        <CartSummary {...cart}><ul className="order-lines">{cart.lines.map(line => <li key={line.id}>
          <span>{line.product.name} {variantLabel(line.variant)} × {line.quantity}</span><strong>{money(line.quantity * line.product.price)}</strong>
        </li>)}</ul><Link to="/cart">Sửa giỏ hàng</Link></CartSummary>
      </div>}
  </Page>
}
