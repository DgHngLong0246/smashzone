import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { useStore } from '../../contexts/StoreContext.jsx'
import { formatDateTime, money } from '../../utils/format.js'

export const stages = { NEW: 'Chờ xác nhận', CONTACT: 'Cần liên hệ', CONFIRMED: 'Đã xác nhận',
  PACKING: 'Đang đóng gói', READY: 'Chờ giao', SHIPPING: 'Đang giao', DELIVERED: 'Đã giao', CANCELLED: 'Đã hủy' }
export function Queue({ filters, setFilters }) {
  const request = useResource('/admin/orders/summary')
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) request.reload() }, 60000)
    return () => clearInterval(timer)
  }, [])
  return <div className="button-row mb-4">
    {Object.entries({ '': 'Tất cả', ...stages, overdue: 'Quá hạn', refund: 'Hoàn tiền' }).map(([key,label]) =>
      <button type="button" key={key} className={(filters.stage ?? '') === key ? 'solid' : 'outline'}
        onClick={() => setFilters({ ...filters, stage: key || undefined })}>
        {label}{key && key !== 'refund' && request.data ? ' · ' + (request.data[key] ?? 0) : ''}
      </button>)}
  </div>
}

export function Timeline({ order, admin }) {
  const history = order.history ?? []
  return <section className="order-review">
    <h2>Hành trình đơn hàng</h2>
    {order.deliveryEstimate && <p>Dự kiến giao {formatDateTime(order.deliveryEstimate)}</p>}
    {!history.length && <p>Đặt lúc {formatDateTime(order.createdAt)}</p>}
    <ol className="order-events">{history.map((h,i) => <li key={i}>
      <strong><span style={{color:i===history.length-1?'var(--color-accent)':'#17aa88'}}>{i===history.length-1?'●':'✓'}</span> {h.message}</strong> · {formatDateTime(h.createdAt)}
      {admin && <small className="block">{h.actor && 'Nhân viên / khách ' + h.actor} {({ PHONE: 'Điện thoại', MESSAGE: 'Tin nhắn', RECORD: 'Đối chiếu hồ sơ' })[h.internal?.method]}
        {h.action === 'CONTACT' && ' · ' + h.internal?.reason} {h.internal?.note}
        {h.internal?.next && ' · Hẹn ' + formatDateTime(h.internal.next)}
        {h.internal?.before && <details><summary>Chi tiết sửa · {h.internal.reason}</summary>
          {Object.entries(h.internal.before).map(([k,v]) => v !== h.internal.after[k] && <p key={k}>{k} · {v || '—'} → {h.internal.after[k] || '—'}</p>)}</details>}
      </small>}
    </li>)}
    {!['DELIVERED','CANCELLED'].includes(order.status)&&[['CONFIRMED','Cửa hàng xác nhận'],['PACKING','Đóng gói'],['PICKED_UP','Bàn giao vận chuyển'],['SHIPPING','Đang giao hàng'],['DELIVERED','Giao thành công']].filter(([action])=>!history.some(h=>h.action===action)).map(([action,label])=><li key={action} style={{opacity:.75}}>○ {label} · Chưa ghi nhận</li>)}</ol>
    {order.nextContactAt && <p>Hẹn liên hệ {formatDateTime(order.nextContactAt)}</p>}
    {order.status === 'PENDING' && <p>Cửa hàng sẽ kiểm tra và xác nhận đơn trong thời gian sớm nhất. <Link to="/contact">Liên hệ cửa hàng</Link></p>}
    {order.status === 'CANCELLED' && <div className="button-row">{order.items.map(i => <Link className="outline" key={i.id} to={'/products/' + i.product.slug}>Mua lại · {i.productName}</Link>)}</div>}
    {order.status !== 'CANCELLED' && order.status !== 'DELIVERED' && <p>Bước tiếp theo · {({ NEW: 'Xác nhận', CONTACT: 'Liên hệ lại', CONFIRMED: 'Đóng gói', PACKING: 'Bàn giao', READY: 'Giao hàng', SHIPPING: 'Nhận hàng' })[order.reviewStage]}</p>}
  </section>
}

const actions = { CONFIRMED: 'Xác nhận đơn', CONTACT: 'Hẹn liên hệ lại', EDIT: 'Sửa giao hàng',
  CANCELLED: 'Từ chối / hủy đơn', PACKING: 'Bắt đầu đóng gói', READY: 'Hoàn tất đóng gói' }
export function ReviewActions({ order, reload }) {
  const dialog = useRef(null)
  const [action, choose] = useState('CONFIRMED')
  const [checks, setChecks] = useState(0)
  useEffect(() => {
    if (order.status === 'PENDING' && window.location.hash === '#confirm' && !dialog.current?.open) {
      dialog.current?.showModal()
    }
  }, [order.id, order.status])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { notify } = useStore()
  if (!['PENDING','CONFIRMED'].includes(order.status)) return null
  const steps = order.status === 'PENDING' ? ['CONFIRMED','CONTACT'] :
    order.reviewStage === 'CONFIRMED' ? ['PACKING'] : order.reviewStage === 'PACKING' ? ['READY'] : []
  const canCancel = order.paymentMethod === 'COD' || (order.paymentStatus !== 'PAID' && !order.payments.some(p => p.status === 'PENDING'))
  async function submit(e) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (action === 'CONFIRMED') body.checked = true
    if (body.next) body.next = new Date(body.next).toISOString()
    if (action === 'EDIT') body.estimate = body.estimate ? new Date(body.estimate).toISOString() : null
    setBusy(true)
    try {
      await api.post('/admin/orders/' + order.id + '/review', { ...body, action, version: order.updatedAt })
      dialog.current.close()
      notify('Đã cập nhật đơn.')
      reload()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <section className="form-stack order-review">
    <p>{order.userId ? 'Thành viên · ' + order.purchased + ' đơn đã giao' : 'Khách vãng lai'} · Đã hẹn {order.history.filter(h => h.action === 'CONTACT').length} lần</p>
    {order.holdUntil && <p>Kiểm tra giữ hàng trước {formatDateTime(order.holdUntil)} · không tự hủy</p>}
    {order.warnings.map(w => <p key={w} role="status">⚠ {w}</p>)}
    <div className="button-row">
      <a className="outline" href={'tel:' + order.phone}>Gọi khách</a>
      {[...steps,'EDIT',...(canCancel ? ['CANCELLED'] : [])].map(key => <button key={key}
        className={key === steps[0] ? 'solid' : 'outline'} onClick={() => { choose(key); setError(''); dialog.current.showModal() }}>{actions[key]}</button>)}
    </div>
    <dialog ref={dialog} className="dialog review-dialog" onClose={() => {
      dialog.current?.querySelector('form')?.reset()
      setChecks(0)
    }}>
      <form key={action} className="form-stack" onSubmit={submit}>
        <h2>{actions[action]}</h2>
        <p>{order.recipientName} · {order.phone} · {order.guestEmail}</p>
        <p>{order.shippingAddress}, {order.ward} {order.province} · {order.note}</p>
        {order.items.map(i => <p key={i.id}>{i.productName} {i.variantLabel} {i.sku} · giữ {i.quantity} × {money(i.unitPrice)} {i.stringing?.type}</p>)}
        <p>Tạm tính {money(order.subtotal)} · giảm {money(order.discount)} · giao {money(order.shippingFee)}</p>
        <strong>{order.paymentMethod} · {money(order.totalAmount)} · {order.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa xác nhận thu'}</strong>
        {action === 'CONFIRMED' && <>
          <label className="field">Cách xác nhận<select name="method"><option value="PHONE">Điện thoại</option><option value="MESSAGE">Tin nhắn</option><option value="RECORD">Kiểm tra hồ sơ</option></select></label>
          <p role="status">Đã kiểm tra {checks}/3 mục. {checks < 3 && 'Tích đủ ba ô bên dưới để lưu xác nhận.'}</p>
          {['người nhận','địa chỉ','sản phẩm'].map(v => <label key={v}><input type="checkbox" required
            onChange={e => setChecks(e.target.form.querySelectorAll('input:checked').length)} /> Đã kiểm tra {v}</label>)}
        </>}
        {action === 'CONTACT' && <>
          <label className="field">Lý do<select name="reason">{['Không nghe máy','Không liên lạc được','Khách hẹn gọi lại','Cần xác nhận địa chỉ','Chưa quyết định','Khác'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="field">Thời gian liên hệ lại<input type="datetime-local" name="next" required /></label>
        </>}
        {action === 'EDIT' && <>
          {Object.entries({ recipientName:'Người nhận', phone:'Số điện thoại', shippingAddress:'Địa chỉ', ward:'Phường/xã', province:'Tỉnh/thành' }).map(([key,label]) =>
            <label className="field" key={key}>{label}<input name={key} required={key !== 'ward'} defaultValue={order[key] ?? ''} /></label>)}
          <label className="field">Ghi chú cho khách<input name="customerNote" defaultValue={order.note ?? ''} /></label>
          <label className="field">Dự kiến giao<input name="estimate" type="datetime-local" defaultValue={order.deliveryEstimate ? new Date(new Date(order.deliveryEstimate).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16) : ''} /></label>
        </>}
        {['EDIT','CANCELLED'].includes(action) && <label className="field">{action === 'EDIT' ? 'Lý do sửa' : 'Lý do hủy hiển thị cho khách'}<input name="reason" required minLength="2" maxLength="250" /></label>}
        <label className="field">Ghi chú nội bộ (không bắt buộc)<textarea name="note" maxLength="500" /></label>
        {error && <p role="alert">{error}</p>}
        <div className="button-row"><button type="button" className="outline" onClick={() => dialog.current.close()}>Đóng</button>
          <button className="solid" disabled={busy || (action === 'CONFIRMED' && checks < 3)}>Lưu xác nhận</button></div>
      </form>
    </dialog>
  </section>
}
