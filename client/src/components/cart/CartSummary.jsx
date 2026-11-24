import { money } from '../../utils/format.js'

export default function CartSummary({ subtotal, shippingFee, discount, totalAmount, children }) {
  return <aside className="panel summary">
    <h2>Tóm tắt đơn hàng</h2>
    <dl><div><dt>Tạm tính</dt><dd>{money(subtotal)}</dd></div>
      <div><dt>Phí vận chuyển</dt><dd>{money(shippingFee)}</dd></div>
      {Number(discount) > 0 && <div><dt>Ưu đãi</dt><dd>−{money(discount)}</dd></div>}
      <div><dt>Tổng cộng</dt><dd>{money(totalAmount)}</dd></div></dl>
    {children}
  </aside>
}
