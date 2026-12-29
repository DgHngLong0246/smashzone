import AfterSale from './AfterSale.jsx'
import { CircleCheck } from 'lucide-react'
import { Queue, ReviewActions, Timeline, stages } from './OrderReview.jsx'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ConfirmButton, Empty, Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { formatDate, formatDateTime, money, paymentLabels, statusLabels } from '../../utils/format.js'
import { PaymentAction } from './PaymentResult.jsx'

const transitions = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
}
const actionLabels = { CONFIRMED: 'Xác nhận đã nhận đơn', SHIPPING: 'Bắt đầu giao', DELIVERED: 'Hoàn tất giao hàng', CANCELLED: 'Hủy đơn' }
const methodLabel = method => method === 'VIETQR' ? 'Chuyển khoản VietQR' : method

export function OrderTable({ orders, admin = false }) {
  if (!orders.length) return <Empty title="Chưa có đơn hàng" />
  return <div className="panel table-panel"><table>
    <thead><tr><th>Mã đơn</th><th>Ngày đặt</th>{admin && <th>Khách / giao hàng</th>}<th>Trạng thái đơn</th><th>Thanh toán</th><th>Tổng tiền</th></tr></thead>
    <tbody>{orders.map(order => <tr key={order.id}>
      <td><Link to={(admin ? '/admin/orders/' : '/account/orders/') + order.id}>{order.orderCode}</Link>
        {admin && order.status === 'PENDING' && <div><Link className="solid" to={'/admin/orders/' + order.id + '#confirm'}>Xác nhận đơn</Link></div>}
      </td>
      <td>{formatDate(order.createdAt)}{admin && order.status === 'PENDING' && <small className="block">Chờ {Math.floor((Date.now()-Date.parse(order.createdAt))/60000)} phút</small>}</td>
      {admin && <td>{order.recipientName} · {order.userId ? 'Thành viên' : 'Khách'}<small className="block">{order.phone} · {order.shippingAddress} {order.ward} {order.province} · {order._count?.items} dòng</small></td>}<td><span className="status" data-status={order.status}>{stages[order.reviewStage] ?? statusLabels[order.status]}</span></td>
      <td>{methodLabel(order.paymentMethod)} · {paymentLabels[order.paymentStatus]}</td><td>{money(order.totalAmount)}</td>

    </tr>)}</tbody>
  </table></div>
}

export function OrderList({ admin = false, filters }) {
  const [page, setPage] = useState(1)
  const request = useResource(admin ? '/admin/orders' : '/orders/my-orders', { page, ...filters })

  return <Resource request={request}>{(items, meta) => <>
    <OrderTable orders={items} admin={admin} />
    <Pagination meta={meta} onPage={setPage} />
  </>}</Resource>
}

export function MyOrders() {
  return <Page title="Đơn hàng của tôi"><OrderSearch /></Page>
}

export function OrderSearch({ admin = false }) {
  const [filters, setFilters] = useState({})
  function search(event) {
    event.preventDefault()
    setFilters({ stage: filters.stage, ...Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value.trim())) })
  }
  return <>
    {admin && <Queue filters={filters} setFilters={setFilters} />}
    <form className="toolbar order-search" onSubmit={search}>
      {admin && <>
        <label className="field">Khách<select name="customer"><option value="">Tất cả</option><option value="guest">Vãng lai</option><option value="member">Thành viên</option></select></label>
        <label><input name="oldest" type="checkbox" value="1" /> Chờ lâu nhất trước</label>
      </>}
      <label className="field">{admin ? 'Mã, tên, điện thoại' : 'Mã đơn'}<input type="search" name="q" maxLength="150" /></label>
      {admin && <>
        <label className="field">Trạng thái đơn<select name="status"><option value="">Tất cả</option>
          {Object.entries(statusLabels).map(([name, label]) => <option key={name} value={name}>{label}</option>)}</select></label>
        <label className="field">Phương thức<select name="paymentMethod"><option value="">Tất cả</option><option>COD</option><option>VNPAY</option><option value="VIETQR">Chuyển khoản VietQR</option></select></label>
        <label className="field">Trạng thái thanh toán<select name="paymentStatus"><option value="">Tất cả</option>
          {Object.entries(paymentLabels).map(([name, label]) => <option key={name} value={name}>{label}</option>)}</select></label>
        <label className="field">Từ ngày<input type="date" name="from" /></label>
        <label className="field">Đến ngày<input type="date" name="to" /></label>
      </>}
      <button className="solid">Tìm đơn</button>
      <button type="reset" className="outline" onClick={() => setFilters({})}>Xóa bộ lọc</button>
    </form>
    <OrderList key={JSON.stringify(filters)} admin={admin} filters={filters} />
  </>
}

export function OrderDetail({ guest = false, admin = false }) {
  const { id } = useParams()
  const { notify } = useStore()
  const [pending, setPending] = useState(false)
  const path = (guest ? '/orders/guest/' : admin ? '/admin/orders/' : '/orders/') + id
  const request = useResource(path)

  async function change(status) {
    setPending(true)
    try {
      await api.patch(path + (admin ? '/status' : '/cancel'), admin ? { status } : {})
      notify('Đã cập nhật đơn hàng.')
    } catch (error) { notify(error.message, 'error') } finally {
      setPending(false)
      request.reload()
    }
  }

  async function paymentUpdate(payment, action, data) {
    setPending(true)
    try {
      await api.post(path + '/payments/' + payment.id + '/' + action, data)
      const message = { reconcile: 'Đã truy vấn giao dịch.', 'refund-request': 'Đã ghi nhận yêu cầu hoàn tiền thủ công.',
        'refund-record': 'Đã lưu kết quả hoàn tiền.' }
      notify(message[action])
    } catch (error) { notify(error.message, 'error') } finally { setPending(false); request.reload() }
  }

  async function confirmTransfer(event) {
    event.preventDefault()
    const reference = new FormData(event.currentTarget).get('reference')
    setPending(true)
    try {
      await api.post(path + '/vietqr/confirm', { reference })
      notify('Đã ghi nhận tiền chuyển khoản.')
      request.reload()
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }

  async function updateSales(endpoint, data, message) {
    setPending(true)
    try {
      await api.post(path + endpoint, data)
      notify(message)
      request.reload()
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }

  return <Resource request={request}>{order =>
    <Page title={'Đơn hàng ' + order.orderCode} actions={<span className="status" data-status={order.status}>{statusLabels[order.status]}</span>}>
      {guest && <section className="panel form-stack mb-4">
        {order.status !== 'CANCELLED' && <><CircleCheck size={32} aria-hidden="true" /><h2>Đã tiếp nhận đơn hàng</h2>
          <p>Cảm ơn bạn đã mua sắm tại SmashZone. Hãy lưu mã đơn để tra cứu cùng số điện thoại nhận hàng.</p></>}
        <p>Đặt lúc {formatDateTime(order.createdAt)} · Dùng trình duyệt đặt hàng để xem chi tiết trong thời hạn phiên khách.</p>
        <div className="button-row"><Link className="outline" to="/track-order">Tra cứu đơn hàng</Link>
          <Link className="solid" to="/products">Tiếp tục mua sắm</Link><Link to="/register">Tạo tài khoản</Link>
          <button className="outline" onClick={() => window.print()}>In phiếu đặt hàng</button></div>
      </section>}
      <AfterSale order={order} guest={guest} admin={admin} reload={request.reload}/>
      <div className="panel order-detail">
        <section className="order-workflow">
          <h2>{admin ? 'Xử lý đơn hàng' : 'Trạng thái đơn hàng'}</h2>
          <Timeline order={order} admin={admin} />
          {admin && !order.shipment && <ReviewActions order={order} reload={request.reload} />}
          {order.confirmedAt && <p>Đã xác nhận lúc {formatDateTime(order.confirmedAt)}{admin && order.confirmedBy && ' · Mã nhân viên ' + order.confirmedBy}</p>}
          <div className="button-row">
            {(!order.shipment ? transitions[order.status] ?? [] : []).filter(status => admin ? status === 'DELIVERED' : order.status === 'PENDING').filter(status => status === 'CANCELLED'
              ? order.paymentMethod === 'COD' || (order.paymentStatus !== 'PAID' && !order.payments.some(payment => payment.status === 'PENDING'))
              : admin && (status === 'CONFIRMED' || order.paymentMethod === 'COD' || (order.paymentStatus === 'PAID'
                && !order.payments.some(payment => payment.applied && payment.reviewReason)))).map(status =>
              <ConfirmButton key={status} className={status === 'CANCELLED' ? 'outline' : 'solid'} disabled={pending}
                message={'Chuyển đơn sang trạng thái “' + statusLabels[status] + '”?'} onConfirm={() => change(status)}>
                {actionLabels[status]}
              </ConfirmButton>)}
          </div>
        </section>
        <h2>Thông tin giao hàng</h2><p>{order.recipientName} · {order.phone}</p><p>{order.shippingAddress}, {order.ward && order.ward + ', '} {order.province}</p>
        {order.note && <p>{order.note}</p>}
        <h2>Sản phẩm</h2><ul className="order-lines">{order.items.map(line => <li key={line.id}>
          <span>{line.productName} {line.variantLabel} × {line.quantity}
            {line.sku && <small className="block">SKU {line.sku}</small>}
            {line.stringing && <small className="block">Căng dây {line.stringing.type} · {line.stringing.tension} lb · {money(line.stringing.fee)}/vợt</small>}
            {line.inventory.map(part => <small className="block" key={part.id}>{part.quantity} × {part.label}</small>)}
          </span><strong>{money(line.subtotal)}</strong>
        </li>)}</ul>
        <p>Phí vận chuyển {money(order.shippingFee)}</p>
        {Number(order.discount) > 0 && <p>Ưu đãi {order.couponCode} · −{money(order.discount)}</p>}
        <p><strong>Tổng cộng {money(order.totalAmount)}</strong> · {methodLabel(order.paymentMethod)}</p>
        <p>Thanh toán · {paymentLabels[order.paymentStatus]}</p>
        {admin && !order.shipment && order.paymentMethod === 'COD' && order.status === 'DELIVERED' && order.paymentStatus === 'PENDING' &&
          <ConfirmButton className="solid" disabled={pending} message={'Xác nhận đã thu ' + money(order.totalAmount) + '?'}
            onConfirm={() => updateSales('/cod/confirm', {}, 'Đã xác nhận thu tiền COD.')}>Xác nhận đã thu tiền COD</ConfirmButton>}
        {admin && order.salesRecognizedAt && <section className="order-workflow form-stack">
          <h2>Doanh số và hoàn tiền</h2>
          <p>Ghi nhận doanh số lúc {formatDateTime(order.salesRecognizedAt)}</p>
          {order.productRefunds.map(refund => <p key={refund.reference}>
            {refund.reference} · {money(refund.amount)} · Thu hồi vốn {money(refund.recoveredCost)} · {formatDateTime(refund.recordedAt)}
          </p>)}
          {order.paymentStatus === 'PAID' && <form className="toolbar order-search" onSubmit={event => {
            event.preventDefault()
            const data = Object.fromEntries(new FormData(event.currentTarget))
            updateSales('/product-refunds', data, 'Đã ghi nhận tiền sản phẩm đã hoàn.')
          }}>
            <label className="field">Mã giao dịch hoàn tiền<input name="reference" required minLength="4" maxLength="120" /></label>
            <label className="field">Tiền sản phẩm đã hoàn (₫)<input name="amount" type="number" min="0.01" step="0.01" required /></label>
            <label className="field">Giá vốn hàng thu hồi khi đổi trả (₫)<input name="recoveredCost" type="number" min="0" required defaultValue="0" /></label>
            <button className="outline" disabled={pending}>Ghi nhận khoản đã hoàn</button>
          </form>}
        </section>}
        {order.paymentMethod === 'VIETQR' && ['PENDING', 'CONFIRMED'].includes(order.status) && order.paymentStatus === 'PENDING' && (
          admin ? <form className="form-stack" onSubmit={confirmTransfer}>
            <label className="field">Mã giao dịch ngân hàng<input name="reference" required minLength="4" maxLength="120" /></label>
            <label><input type="checkbox" required /> Đã đối chiếu đúng số tiền {money(order.totalAmount)} và mã đơn {order.orderCode} trên sao kê.</label>
            <button className="solid self-start" disabled={pending}>Xác nhận đã nhận tiền</button>
          </form> : <section className="form-stack">
            <h2>Quét VietQR để chuyển khoản</h2>
            <p>Chuyển đúng <strong>{money(order.totalAmount)}</strong> với nội dung <strong>{order.orderCode}</strong>.</p>
            <img src={order.transferQrUrl} alt="Mã VietQR nhận chuyển khoản" className="w-64 max-w-full rounded-lg" />
            <p>Đơn chờ cửa hàng đối soát. Nếu đã chuyển tiền, hãy <Link to="/contact">liên hệ cửa hàng</Link> trước khi hủy đơn.</p>
          </section>
        )}
        {admin && order.transferConfirmedAt && <p>Đã nhận chuyển khoản · {formatDateTime(order.transferConfirmedAt)} · {order.transferReference}</p>}
        {!admin && <PaymentAction order={order} />}
        {admin && order.payments.length > 0 && <section className="form-stack">
          <h2>Lịch sử giao dịch VNPAY</h2>
          {order.payments.map(payment => <article key={payment.id} className="payment form-stack">
            <p>{payment.transactionRef} · {paymentLabels[payment.status]} · {money(payment.amount)}</p>
            <p>{formatDateTime(payment.createdAt)}{payment.paidAt && ' · Thanh toán ' + formatDateTime(payment.paidAt)}</p>
            {payment.providerTransactionNo && <p>Mã VNPAY {payment.providerTransactionNo}</p>}
            {payment.reviewReason && <p>{payment.reviewReason}</p>}
            {payment.refundReference && <p>Hoàn tiền · {payment.refundReference} · {formatDateTime(payment.refundedAt)}</p>}
            <div className="button-row">
              {payment.status === 'PENDING' && <button type="button" className="outline" disabled={pending} onClick={() => paymentUpdate(payment, 'reconcile')}>Truy vấn VNPAY</button>}
              {payment.status === 'PAID' && !payment.reviewReason && <ConfirmButton disabled={pending} message="Ghi nhận cần hoàn tiền qua VNPAY?" onConfirm={() => paymentUpdate(payment, 'refund-request')}>Yêu cầu hoàn tiền</ConfirmButton>}
            </div>
            {payment.status === 'PAID' && payment.reviewReason && <form className="toolbar order-search" onSubmit={event => {
              event.preventDefault()
              paymentUpdate(payment, 'refund-record', { reference: new FormData(event.currentTarget).get('reference') })
            }}>
              <label className="field">Mã hoàn toàn phần đã xác minh trên VNPAY<input name="reference" required minLength="4" maxLength="120" /></label>
              <button className="outline" disabled={pending}>Lưu kết quả hoàn tiền</button>
            </form>}
          </article>)}
        </section>}
      </div>
    </Page>
  }</Resource>
}
