import { ReportFilters, SalesReport, range } from './SalesReport.jsx'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { money } from '../../utils/format.js'
import { OrderTable } from '../user/Orders.jsx'

export default function Dashboard() {
  const [period, setPeriod] = useState(() => range('annual'))
  const request = useResource('/admin/dashboard', period)
  const summary = useResource('/admin/orders/summary')
  return <Page title="Tổng quan cửa hàng" actions={<Link className="outline" to="/demo">Xem bản demo</Link>}>
    {summary.data && <Link className="panel block mb-4" to="/admin/orders">Xử lý đơn hàng · {summary.data.NEW ?? 0} mới · {summary.data.CONTACT ?? 0} cần liên hệ · {summary.data.overdue} quá hạn →</Link>}
    <ReportFilters period={period} setPeriod={setPeriod}/>
    <Resource request={request}>{data => {
    return <>
      <SalesReport data={data}/>
      {data.guestOrders != null && <p className="sales-caption">Đơn khách vãng lai trong kỳ · {data.guestOrders}</p>}
      {data.recognizedOrders != null && <p className="sales-caption">Đơn đã ghi nhận kể cả hoàn tiền · {data.recognizedOrders}</p>}
      <div className="dashboard-grid">
        <section className="panel low-stock"><h2>Tiền đã thu · {money(data.collected)}</h2><ul>
          <li><span>COD · {data.codOrders} đơn</span><strong>{money(data.codCollected)}</strong></li>
          <li><span>VNPAY · {data.onlineOrders} đơn</span><strong>{money(data.onlineCollected)}</strong></li>
          <li><span>VietQR · {data.transferOrders} đơn</span><strong>{money(data.transferCollected)}</strong></li>
        </ul></section>
        <section className="panel low-stock"><h2>Sản phẩm sắp hết</h2>
          {data.lowStock.length ? <ul>{data.lowStock.map(product => <li key={product.id}>
            <Link to={'/admin/products/' + product.id + '/edit'}>{product.name}</Link><strong>{product.stock}</strong>
          </li>)}</ul> : <p>Không có sản phẩm sắp hết.</p>}
        </section>
        <section className="panel low-stock"><h2>Sản phẩm bán chạy</h2>{data.bestSellers.length
          ? <ul>{data.bestSellers.map(item => <li key={item.id}><Link to={'/admin/products/' + item.id + '/edit'}>{item.name}</Link><strong>{item.quantity}</strong></li>)}</ul>
          : <p>Chưa có đơn đã giao trong kỳ.</p>}</section>
      </div>
      <section className="dashboard-orders"><h2>Đơn hàng gần đây</h2><OrderTable orders={data.recentOrders} admin /></section>
    </>
  }}</Resource></Page>
}
