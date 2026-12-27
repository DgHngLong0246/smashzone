import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Page } from '../../components/common/UI.jsx'
import { api } from '../../services/api.js'
import { statusLabels } from '../../utils/format.js'

export default function TrackOrder() {
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function track(e) {
    e.preventDefault()
    setMessage('')
    setBusy(true)
    try {
      const { data } = await api.post('/orders/guest/track', Object.fromEntries(new FormData(e.currentTarget)))
      if (data.id) navigate('/order-success/' + data.id)
      else setMessage(statusLabels[data.status] + '. Để xem chi tiết, dùng trình duyệt đã đặt hàng hoặc liên hệ cửa hàng.')
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }
  return <Page title="Tra cứu đơn hàng">
    <form className="panel form-stack max-w-xl mx-auto" onSubmit={track}>
      <p>Dành cho đơn đặt không đăng nhập. Thành viên xem <Link to="/account/orders">đơn hàng của tôi</Link>.</p>
      <label className="field">Mã đơn hàng<input name="code" required maxLength="120" placeholder="SZ-…" /></label>
      <label className="field">Số điện thoại nhận hàng<input type="tel" name="number" required pattern="(0|[+]84)[0-9]{9}" /></label>
      <button className="solid" disabled={busy}>Tra cứu</button>
      <p role="status">{message}</p><Link to="/contact">Liên hệ cửa hàng</Link>
    </form>
  </Page>
}
