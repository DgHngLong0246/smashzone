import { usePromotion } from '../../hooks/usePromotion.js'
import { z } from 'zod'
import { Banknote } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useEffect, useRef, useState } from 'react'
import { ProductImage } from '../../components/products/ProductCard.jsx'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CartSummary from '../../components/cart/CartSummary.jsx'
import { Empty, Field, Loading, Page, RequestError } from '../../components/common/UI.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useCart } from '../../contexts/CartContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { api, applyFormError } from '../../services/api.js'
import { useResource } from '../../hooks/useResource.js'
import { cartLineKey, checkoutTotals, money, unitPrice, variantLabel } from '../../utils/format.js'
import { readCheckoutReview, reviewLines, saveCheckoutReview } from '../../services/cartSelection.js'

const schema = z.object({
  recipientName: z.string().trim().min(2, 'Nhập họ tên người nhận.').max(100),
  phone: z.string().trim().regex(/^(?:0|\+84)[0-9]{9}$/, 'Nhập số điện thoại Việt Nam hợp lệ.'),
  shippingAddress: z.string().trim().min(5, 'Nhập địa chỉ giao hàng.').max(200),
  province: z.string().trim().min(2, 'Nhập tỉnh hoặc thành phố.').max(100),
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự.'),
  guestEmail: z.union([z.literal(''), z.email('Email chưa hợp lệ').max(254)]).optional(),
  ward: z.string().trim().min(2, 'Nhập phường hoặc xã.').max(100).optional(),
  paymentMethod: z.enum(['COD', 'VNPAY', 'VIETQR']),
})

export default function Checkout() {
  const { user, loading } = useAuth()
  return loading ? <Loading /> : <CheckoutForm key={user?.id ?? 'guest'} user={user} />
}

function CheckoutForm({ user }) {
  const { notify } = useStore()
  const cart = useCart()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const methods = useResource('/payments/methods')
  const addresses = useResource(user ? '/shopping/addresses' : null)
  const [services, setServices] = useState({})
  const [recovering, setRecovering] = useState(false)
  const [, refreshReview] = useState(0)
  const [reviewRequired, setReviewRequired] = useState(false)
  const storageKey = 'smashzone.checkout.' + (user?.id ?? 'guest')
  const [recent, setRecent] = useState(() => {
    try { return sessionStorage.getItem(storageKey) } catch { return null }
  })
  const attempt = useRef(null)
  const requested = [...new Set(params.getAll('item'))]
  const amountRequested = Number(params.get('quantity'))
  const buyQuantity = requested.length === 1 && Number.isInteger(amountRequested) && amountRequested >= 1 && amountRequested <= 99
    ? amountRequested : undefined
  const selection = params.toString()
  const selected = cart.lines.filter(line => requested.length
    ? requested.includes(cartLineKey(line)) : !cart.excluded.includes(cartLineKey(line)))
  const snapshot = attempt.current?.selection === params.toString() ? attempt.current.lines : null
  const baseLines = (snapshot ?? selected).map(line => buyQuantity ? {
    ...line, quantity: buyQuantity, available: buyQuantity <= Math.min(line.quantity, line.product.stock),
  } : line)
  const guestItems = baseLines.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity }))
  const [quoteVersion, updateQuote] = useState(0)
  const [quote, setQuote] = useState(null)
  const quoteKey = JSON.stringify([guestItems, quoteVersion])
  useEffect(() => {
    if (user || !guestItems.length) return
    const controller = new AbortController()
    api.post('/orders/guest/quote', { guestItems }, { signal: controller.signal })
      .then(({ data }) => setQuote({ key: quoteKey, lines: data.lines }))
      .catch(error => { if (!controller.signal.aborted) setQuote({ key: quoteKey, error }) })
    return () => controller.abort()
  }, [quoteKey, user])
  const verified = !user && quote?.key === quoteKey ? quote.lines : null
  const reviewedLines = verified ?? baseLines
  const lines = reviewedLines.map(line => {
    const rule = line.product.stringing
    const choice = services[line.id]
    return rule && choice?.type ? { ...line, stringing: { ...choice, fee: rule.fee } } : line
  })
  const stringing = lines.flatMap(line => line.stringing ? [{ itemId: line.id, type: line.stringing.type, tension: Number(line.stringing.tension) }] : [])
  const form = useForm({
    resolver: zodResolver(schema), defaultValues: { recipientName: user?.name ?? '', phone: user?.phone ?? '', note: '', paymentMethod: 'COD' },
  })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = form
  const canOrder = Boolean(user || verified) && lines.length > 0 && (!requested.length || requested.length === lines.length) && (!buyQuantity || selected[0]?.quantity >= buyQuantity) && lines.every(line => line.available)
  const savedReview = readCheckoutReview(selection)
  const currentReview = reviewLines(reviewedLines)
  const changedLines = reviewedLines.filter(line => {
    const key = cartLineKey(line)
    const previous = savedReview?.[key]
    return previous && ((!user && previous.stock != null && previous.stock !== currentReview[key].stock) || previous.price !== currentReview[key].price || previous.quantity !== line.quantity
      || previous.available !== line.available)
  })
  const needsReview = reviewRequired || changedLines.length > 0
  const promo = usePromotion(lines, Boolean(user), stringing, buyQuantity, canOrder)
  const appliedCoupon = promo.data
  const checkingCoupon = promo.pending
  const totals = appliedCoupon ?? checkoutTotals(lines)

  function fillAddress(address) {
    if (!address) return
    for (const key of ['recipientName', 'phone', 'shippingAddress', 'province']) form.setValue(key, address[key], { shouldValidate: true })
  }

  const initialized = useRef(false)
  useEffect(() => {
    if (!addresses.data || initialized.current) return
    initialized.current = true
    if (!form.formState.isDirty) fillAddress(addresses.data.find(address => address.isDefault))
  }, [addresses.data, form.formState.isDirty])

  function remember(key) {
    setRecent(key)
    try {
      if (key) sessionStorage.setItem(storageKey, key)
      else sessionStorage.removeItem(storageKey)
    } catch { /* Retry within the open checkout still works without storage. */ }
  }

  async function recover() {
    setRecovering(true)
    try {
      const { data } = await api.get((user ? '/orders/recover/' : '/orders/guest/recover/') + recent)
      if (!user) cart.clearPurchased(data.items)
      remember(null)
      navigate(!user ? '/order-success/' + data.id : data.paymentMethod === 'VNPAY' ? '/payment-result?order=' + data.id : '/account/orders/' + data.id, { replace: true })
    } catch (error) {
      if (error.status === 404) remember(null)
      notify(error.status === 404 ? 'Chưa tìm thấy đơn cho lần gửi gần nhất.' : error.message, 'error')
    } finally { setRecovering(false) }
  }

  function checkCoupon(event) {
    event.preventDefault()
    const code = event.nativeEvent.submitter?.value === 'best' ? 'SZ-BEST' : new FormData(event.currentTarget).get('code').trim().toUpperCase()
    promo.apply(code)
  }

  async function submit(values) {
    if (!canOrder || needsReview || methods.loading || checkingCoupon || promo.error) return
    if (recent && !attempt.current) return recover()
    try {
      const expected = {
        total: Number(totals.totalAmount),
        items: lines.map(line => ({ id: line.id, quantity: line.quantity, unitPrice: Number(unitPrice(line)), ...(!user && { stock: line.variant?.stock ?? line.product.stock }) }))
          .sort((left, right) => left.id.localeCompare(right.id)),
      }
      const body = { ...values, ...(!user ? { guestItems, guestEmail: values.guestEmail || undefined }
          : { itemIds: lines.map(line => line.id).sort(), buyQuantity }), stringing,
        ...(appliedCoupon && { couponCode: appliedCoupon.couponCode }),
        ...((!user || methods.data?.checkoutReview) && { expected }) }
      const signature = JSON.stringify(body)
      if (recent && attempt.current?.signature !== signature) return recover()
      if (attempt.current?.signature !== signature) {
        attempt.current = { signature, key: crypto.randomUUID(), lines: snapshot ?? selected, selection: params.toString() }
      }
      remember(attempt.current.key)
      const order = await cart.checkout({ ...body, idempotencyKey: attempt.current.key })
      remember(null)
      sessionStorage.removeItem('sz.apply')
      if (order.paymentMethod === 'VNPAY') {
        try {
          const { data } = await api.post(!user ? '/orders/guest/' + order.id + '/pay' : '/payments/vnpay/' + order.id + '/create')
          window.location.assign(data.paymentUrl)
        } catch (error) {
          notify(error.message, 'error')
          navigate((user ? '/payment-result?order=' : '/payment-result?guest=1&order=') + order.id, { replace: true })
        }
        return
      }
      notify((order.paymentMethod === 'VIETQR' ? 'Đơn đang chờ chuyển khoản. Mã đơn ' : 'Đã đặt hàng. Mã đơn ') + order.orderCode)
      navigate((user ? '/account/orders/' : '/order-success/') + order.id, { replace: true })
    } catch (error) {
      applyFormError(form, error)
      if (error.status >= 400 && error.status < 500) {
        attempt.current = null
        remember(null)
      }
      if (error.status === 409) {
        promo.apply('')
        setReviewRequired(true)
        updateQuote(v => v + 1)
        cart.refresh()
      }
    }
  }

  if (cart.loading) return <Loading />
  if (cart.error) return <Page title="Đặt hàng"><RequestError error={cart.error} retry={cart.refresh} /></Page>
  return <Page title="Đặt hàng">
    {!user && <p className="panel mb-4">Bạn đã có tài khoản? <Link className="underline" to="/login" state={{ from: '/checkout?' + selection }}>Đăng nhập</Link> để sử dụng địa chỉ đã lưu và theo dõi đơn hàng thuận tiện hơn.</p>}
    {!user && quote?.key === quoteKey && quote.error && <RequestError error={quote.error} retry={() => updateQuote(v => v + 1)} />}
    {recent && <button type="button" className="outline mb-4" disabled={recovering || isSubmitting} onClick={recover}>Kiểm tra đơn vừa gửi</button>}
    {!lines.length ? <Empty title="Sản phẩm đã chọn không còn trong giỏ"><Link className="solid" to="/cart">Xem giỏ hàng</Link></Empty>
      : <div className="checkout-grid">
        <form id="shipping-form" className="panel form-stack" onSubmit={handleSubmit(submit)} noValidate>
          <section className="checkout-section" aria-labelledby="shipping-heading">
            <h2 id="shipping-heading">Thông tin giao hàng</h2>
            {addresses.data?.length > 0 && <label className="field">Sổ địa chỉ
              <select defaultValue={addresses.data.find(address => address.isDefault)?.id ?? ''} onChange={event => fillAddress(addresses.data.find(address => address.id === event.target.value))}>
                <option value="">Nhập thủ công</option>
                {addresses.data.map(address => <option key={address.id} value={address.id}>{address.recipientName} · {address.shippingAddress}</option>)}
              </select></label>}
            <Field label="Họ tên" error={errors.recipientName}><input autoComplete="name" {...register('recipientName')} /></Field>
            <Field label="Số điện thoại" error={errors.phone}><input type="tel" autoComplete="tel" {...register('phone')} /></Field>
            {!user && <>
              <Field label="Email (không bắt buộc)" error={errors.guestEmail}><input type="email" autoComplete="email" {...register('guestEmail')} /></Field>
              <Field label="Phường/xã" error={errors.ward}><input autoComplete="address-level2" {...register('ward')} /></Field>
            </>}
            <Field label="Địa chỉ" error={errors.shippingAddress}><input autoComplete="street-address" {...register('shippingAddress')} /></Field>
            <Field label="Tỉnh/thành phố" error={errors.province}><input autoComplete="address-level1" {...register('province')} /></Field>
            <Field label="Ghi chú" error={errors.note}><textarea rows="3" {...register('note')} /></Field>
          </section>
          {lines.filter(line => line.product.stringing).map(line => {
            const rule = line.product.stringing
            const choice = services[line.id]
            return <fieldset key={line.id} className="form-stack">
              <legend>Căng dây · {line.product.name}</legend>
              <label className="field">Loại dây<select value={choice?.type ?? ''} onChange={event => {
                const type = event.target.value
                setServices(current => ({ ...current, [line.id]: { type, tension: rule.min } }))
              }}>
                <option value="">Không căng dây</option>
                {rule.strings.map(type => <option key={type}>{type}</option>)}
              </select></label>
              {choice?.type && <>
                <label className="field">Mức căng (lb)<select value={choice.tension} onChange={event => {
                  const tension = Number(event.target.value)
                  setServices(current => ({ ...current, [line.id]: { ...choice, tension } }))
                }}>{Array.from({ length: rule.max - rule.min + 1 }, (_, index) => rule.min + index).map(value => <option key={value}>{value}</option>)}</select></label>
                <p>Phụ phí {money(rule.fee)} mỗi vợt</p>
              </>}
            </fieldset>
          })}
          <fieldset className="payment-methods">
            <legend>Phương thức thanh toán</legend>
            <label className="payment"><input type="radio" value="COD" {...register('paymentMethod')} /><Banknote size={22} aria-hidden="true" />
              <span><strong>COD</strong><small>Thanh toán khi nhận hàng</small></span></label>
            {methods.data?.vnpay && <label className="payment"><input type="radio" value="VNPAY" {...register('paymentMethod')} />
              <img src="/images/vnpay.svg" width="72" height="22" alt="" />
              <span><strong>VNPAY</strong><small>{methods.data.vnpaySandbox
                ? 'Chế độ thử nghiệm · Chỉ dùng thẻ test, không nhập thông tin thẻ thật.'
                : 'Thanh toán trực tuyến qua cổng VNPAY'}</small></span></label>}
            {methods.data?.vietqr && <label className="payment"><input type="radio" value="VIETQR" {...register('paymentMethod')} />
              <span><strong>Chuyển khoản VietQR</strong><small>Quét mã trong chi tiết đơn. Cửa hàng xác nhận sau khi nhận tiền.</small></span></label>}
            {errors.paymentMethod && <p className="form-error" role="alert">{errors.paymentMethod.message}</p>}
          </fieldset>
          <section className="checkout-confirm" aria-labelledby="checkout-confirm-heading">
            <h2 id="checkout-confirm-heading">Xác nhận đơn hàng</h2>
            {!user && !verified && !quote?.error && <p role="status">Đang kiểm tra giá và tồn kho…</p>}
            {!canOrder && (user || verified) && <p className="form-error">Một số món đã hết hàng, thiếu số lượng hoặc không còn trong giỏ.
              {' '}<Link to="/cart">Kiểm tra giỏ hàng</Link></p>}
            {needsReview && canOrder && <div role="status">
              <p>Giá, số lượng hoặc ưu đãi đã thay đổi. Hãy kiểm tra lại tóm tắt đơn hàng.</p>
              {changedLines.map(line => <p key={line.id}>{line.product.name} {variantLabel(line.variant)} · {line.quantity} × {money(unitPrice(line))} · Còn {line.variant?.stock ?? line.product.stock}</p>)}
              <button type="button" className="outline" onClick={() => {
                saveCheckoutReview(selection, reviewedLines)
                setReviewRequired(false)
                refreshReview(v => v + 1)
                form.clearErrors('root')
              }}>Xác nhận thông tin cập nhật</button>
            </div>}
            {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
          </section>
        </form>
        <CartSummary {...totals}><ul className="order-lines">{lines.map(line => <li key={line.id}>
          <span><span className="block w-14"><ProductImage product={line.product} sizes="56px" /></span>{line.product.name} {variantLabel(line.variant)} × {line.quantity}<small className="block">{money(unitPrice(line))}/sản phẩm {line.stringing && '· ' + line.stringing.type + ' ' + line.stringing.tension + ' lb'}</small></span><strong>{money(line.quantity * unitPrice(line))}</strong>
        </li>)}</ul>
          <form className="form-stack" onSubmit={checkCoupon}>
            <label className="field">Mã ưu đãi<input name="code" defaultValue={sessionStorage.getItem('sz.offer') ?? ''} required minLength="2" maxLength="32" /></label>
            <div className="button-row"><button className="outline" disabled={!canOrder || checkingCoupon || isSubmitting}>Áp dụng</button>
              <button className="outline" formNoValidate value="best" disabled={!canOrder || checkingCoupon || isSubmitting}>Áp dụng mã tốt nhất{promo.best && ' · ' + promo.best.couponCode + ' (−' + money(promo.best.discount) + ')'}</button>
              {promo.code && <button type="button" className="outline" disabled={isSubmitting} onClick={event => {
                sessionStorage.removeItem('sz.offer')
                event.currentTarget.form.elements.code.value = ''
                promo.apply('')
              }}>Bỏ mã</button>}</div>
            {checkingCoupon && <p role="status">Đang tính lại ưu đãi…</p>}
            {promo.error && <p className="form-error" role="alert">{promo.error} Hãy bỏ hoặc thay mã để tiếp tục.</p>}
            {appliedCoupon && <p role="status">Đã áp dụng {appliedCoupon.couponCode} · tiết kiệm {money(appliedCoupon.discount)}</p>}
          </form>
          <Link to="/cart">Sửa giỏ hàng</Link>
          <button form="shipping-form" className="solid checkout-submit" disabled={!canOrder || needsReview || methods.loading || isSubmitting || cart.pending || checkingCoupon || Boolean(promo.error) || recovering}>
            {isSubmitting ? 'Đang đặt hàng…' : 'Đặt hàng'}
          </button>
        </CartSummary>
      </div>}
  </Page>
}
