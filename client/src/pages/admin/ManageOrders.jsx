import { useState } from 'react'
import { Page } from '../../components/common/UI.jsx'
import { statusLabels } from '../../utils/format.js'
import { OrderList } from '../user/Orders.jsx'

export default function ManageOrders() {
  const [status, setStatus] = useState('')
  return <Page title="Quản lý đơn hàng">
    <div className="toolbar"><select aria-label="Trạng thái đơn hàng" value={status} onChange={event => setStatus(event.target.value)}>
      <option value="">Mọi trạng thái</option>{Object.entries(statusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></div>
    <OrderList key={status} admin status={status || undefined} />
  </Page>
}
