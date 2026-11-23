import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ConfirmButton, Empty, Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { formatDate, money, statusLabels } from '../../utils/format.js'

const transitions = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
}
const actionLabels = { CONFIRMED: 'Xác nhận đơn', SHIPPING: 'Bắt đầu giao', DELIVERED: 'Hoàn tất giao hàng', CANCELLED: 'Hủy đơn' }

export function OrderTable({ orders, admin = false, confirmOrder, confirming }) {
  if (!orders.length) return <Empty title="Chưa có đơn hàng" />
  return <div className="panel table-panel"><table>
    <thead><tr><th>Mã đơn</th><th>Ngày đặt</th><th>Trạng thái</th><th>Tổng tiền</th>{confirmOrder && <th>Thao tác</th>}</tr></thead>
    <tbody>{orders.map(order => <tr key={order.id}>
      <td><Link to={(admin ? '/admin/orders/' : '/account/orders/') + order.id}>{order.orderCode}</Link></td>
      <td>{formatDate(order.createdAt)}</td><td><span className="status">{statusLabels[order.status]}</span></td><td>{money(order.totalAmount)}</td>
      {confirmOrder && <td>{order.status === 'PENDING' &&
        <ConfirmButton disabled={confirming} message={'Xác nhận đơn ' + order.orderCode + '?'} onConfirm={() => confirmOrder(order.id)}>
          {actionLabels.CONFIRMED}
        </ConfirmButton>}</td>}
    </tr>)}</tbody>
  </table></div>
}

export function OrderList({ admin = false, status }) {
  const [page, setPage] = useState(1)
  const [confirming, setConfirming] = useState(false)
  const { notify } = useStore()
  const request = useResource(admin ? '/admin/orders' : '/orders/my-orders', { page, status })

  async function confirmOrder(id) {
    setConfirming(true)
    try {
      await api.patch('/admin/orders/' + id + '/status', { status: 'CONFIRMED' })
      notify('Đã xác nhận đơn hàng.')
    } catch (error) { notify(error.message) } finally {
      setConfirming(false)
      request.reload()
    }
  }

  return <Resource request={request}>{(items, meta) => <>
    <OrderTable orders={items} admin={admin} confirmOrder={admin ? confirmOrder : undefined} confirming={confirming} />
    <Pagination meta={meta} onPage={setPage} />
  </>}</Resource>
}

export function MyOrders() {
  return <Page title="Đơn hàng của tôi"><OrderList /></Page>
}

export function OrderDetail({ admin = false }) {
  const { id } = useParams()
  const { notify } = useStore()
  const [pending, setPending] = useState(false)
  const path = (admin ? '/admin/orders/' : '/orders/') + id
  const request = useResource(path)

  async function change(status) {
    setPending(true)
    try {
      await api.patch(path + (admin ? '/status' : '/cancel'), admin ? { status } : {})
      notify('Đã cập nhật đơn hàng.')
    } catch (error) { notify(error.message) } finally {
      setPending(false)
      request.reload()
    }
  }

  return <Resource request={request}>{order =>
    <Page title={'Đơn hàng ' + order.orderCode} actions={<span className="status">{statusLabels[order.status]}</span>}>
      <div className="panel order-detail">
        <h2>Thông tin giao hàng</h2><p>{order.recipientName} · {order.phone}</p><p>{order.shippingAddress}, {order.province}</p>
        {order.note && <p>{order.note}</p>}
        <h2>Sản phẩm</h2><ul className="order-lines">{order.items.map(line => <li key={line.id}>
          <span>{line.productName} {line.variantLabel} × {line.quantity}</span><strong>{money(line.subtotal)}</strong>
        </li>)}</ul>
        <p>Phí vận chuyển {money(order.shippingFee)}</p><p><strong>Tổng cộng {money(order.totalAmount)}</strong> · {order.paymentMethod}</p>
        <div className="button-row">
          {(transitions[order.status] ?? []).filter(status => admin || status === 'CANCELLED').map(status =>
            <ConfirmButton key={status} disabled={pending} message={'Chuyển đơn sang trạng thái “' + statusLabels[status] + '”?'} onConfirm={() => change(status)}>
              {actionLabels[status]}
            </ConfirmButton>)}
        </div>
      </div>
    </Page>
  }</Resource>
}
