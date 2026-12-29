import { CircleCheck, Clock3, CircleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Empty, Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { money } from '../../utils/format.js'

export function PaymentAction({ order }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const attempt = order.payments[0]
  const verifying = attempt?.status === 'PENDING'
  const canRetry = order.paymentMethod === 'VNPAY' && ['PENDING', 'CONFIRMED'].includes(order.status)
    && !['PAID', 'REFUNDED'].includes(order.paymentStatus)
    && !(verifying && (attempt.reviewReason || new Date(attempt.expiresAt) <= new Date()))
  const methods = useResource(canRetry ? '/payments/methods' : null)
  if (!canRetry || !methods.data?.vnpay) return null

  async function pay() {
    setPending(true)
    setError('')
    try {
      const { data } = await api.post(!order.userId ? '/orders/guest/' + order.id + '/pay' : '/payments/vnpay/' + order.id + '/create')
      window.location.assign(data.paymentUrl)
    } catch (failure) { setError(failure.message); setPending(false) }
  }
  return <div className="form-stack">
    <button type="button" className="solid self-start" disabled={pending} onClick={pay}>{verifying ? 'Mở lại giao dịch hiện tại' : 'Thử thanh toán lại'}</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>
}

function Result({ order, reload }) {
  const reviewing = order.payments.some(payment => payment.reviewReason)
  const paid = order.paymentStatus === 'PAID' && order.status !== 'CANCELLED'
  const refunded = order.paymentStatus === 'REFUNDED'
  const pending = !paid && order.status !== 'CANCELLED' && order.paymentStatus === 'PENDING'
  const attempt = order.payments.find(payment => payment.applied) ?? order.payments[0]
  useEffect(() => {
    if (!pending) return
    const timer = window.setTimeout(reload, 5000)
    return () => window.clearTimeout(timer)
  }, [pending, reload])
  const Icon = paid ? CircleCheck : pending ? Clock3 : CircleAlert
  return <div className="panel form-stack payment-result" data-result={paid ? 'paid' : pending ? 'pending' : refunded ? 'refunded' : 'failed'}>
    <Icon size={34} aria-hidden="true" />
    <h2>{paid ? 'Thanh toán thành công' : refunded ? 'Đã hoàn tiền' : pending ? 'Đang xác minh thanh toán' : 'Đơn hàng chưa thanh toán'}</h2>
    <p>Mã đơn {order.orderCode} · VNPAY · {money(order.totalAmount)}</p>
    {attempt?.providerTransactionNo && <p>Mã giao dịch {attempt.providerTransactionNo}</p>}
    {reviewing && !refunded && <p>Cửa hàng đang đối soát giao dịch. Vui lòng xem lại trạng thái đơn sau.</p>}
    {pending && !reviewing && <p>Bạn có thể theo dõi cập nhật tại chi tiết đơn hàng.</p>}
    {!pending && !paid && !refunded && <p>{attempt?.status === 'CANCELLED' ? 'Giao dịch đã bị hủy.' : order.paymentStatus === 'EXPIRED' ? 'Giao dịch đã hết hạn.' : 'Cổng thanh toán chưa ghi nhận thanh toán thành công.'}</p>}
    <div className="button-row"><Link className="outline" to={(order.userId ? '/account/orders/' : '/order-success/') + order.id}>Xem đơn hàng</Link>
      <Link className="outline" to="/products">Tiếp tục mua sắm</Link></div>
    {!pending && <PaymentAction order={order} />}
  </div>
}

export default function PaymentResult() {
  const [params] = useSearchParams()
  const id = params.get('order')
  const request = useResource(id ? (params.has('guest') ? '/orders/guest/' : '/orders/') + encodeURIComponent(id) : null)
  return <Page title="Kết quả thanh toán"><Resource request={request}>{order => order?.paymentMethod === 'VNPAY'
    ? <Result order={order} reload={request.reload} />
    : <Empty title="Chưa tìm thấy giao dịch"><Link className="outline" to="/account/orders">Xem đơn hàng</Link></Empty>}</Resource></Page>
}
