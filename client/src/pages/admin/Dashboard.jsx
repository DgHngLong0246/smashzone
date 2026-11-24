import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { money } from '../../utils/format.js'
import { OrderTable } from '../user/Orders.jsx'

export default function Dashboard() {
  const [period, setPeriod] = useState({})
  const request = useResource('/admin/dashboard', period)
  return <Page title="Tổng quan cửa hàng"><form className="toolbar order-search" onSubmit={event => {
    event.preventDefault()
    setPeriod(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value)))
  }}>
    <label className="field">Từ ngày<input type="date" name="from" /></label>
    <label className="field">Đến ngày<input type="date" name="to" /></label>
    <button className="solid">Xem báo cáo</button>
    <button type="reset" className="outline" onClick={() => setPeriod({})}>Đặt lại</button>
  </form><Resource request={request}>{data => {
    const stats = [
      ['Sản phẩm đang bán', data.products], ['Khách hàng', data.users], ['Đơn hàng', data.orders],
      ['Doanh thu đơn đã giao', money(data.revenue)], ['Tiền đã thu', money(data.collected)],
      ['Đơn chờ xử lý', data.pending], ['Đã giao', data.delivered], ['Đã hủy', data.cancelled], ['Sắp hết hàng', data.lowStockCount],
    ]
    const max = Math.max(1, ...data.monthlyRevenue.map(month => Number(month.amount)))
    return <>
      <div className="stats-grid">{stats.map(([label, value]) => <div key={label} className="panel stat"><p>{label}</p><strong>{value}</strong></div>)}</div>
      <div className="dashboard-grid">
        <section className="panel chart"><h2>Doanh thu theo tháng</h2>
          {data.monthlyRevenue.map(month => <div key={month.month} className="chart-row">
            <span>{month.month}</span><div className="chart-track" aria-hidden="true"><div style={{ width: (Number(month.amount) / max * 100) + '%' }} /></div><strong>{money(month.amount)}</strong>
          </div>)}
        </section>
        <section className="panel low-stock"><h2>Sản phẩm sắp hết</h2>
          {data.lowStock.length ? <ul>{data.lowStock.map(product => <li key={product.id}>
            <Link to={'/admin/products/' + product.id + '/edit'}>{product.name}</Link><strong>{product.stock}</strong>
          </li>)}</ul> : <p>Không có sản phẩm sắp hết.</p>}
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel low-stock"><h2>Tiền thu theo phương thức</h2><ul>
          <li><span>COD · {data.codOrders} đơn</span><strong>{money(data.codCollected)}</strong></li>
          <li><span>VNPAY · {data.onlineOrders} đơn</span><strong>{money(data.onlineCollected)}</strong></li>
          <li><span>VietQR · {data.transferOrders} đơn</span><strong>{money(data.transferCollected)}</strong></li>
        </ul></section>
        <section className="panel low-stock"><h2>Sản phẩm bán chạy</h2>{data.bestSellers.length
          ? <ul>{data.bestSellers.map(item => <li key={item.id}><Link to={'/admin/products/' + item.id + '/edit'}>{item.name}</Link><strong>{item.quantity}</strong></li>)}</ul>
          : <p>Chưa có đơn đã giao trong kỳ.</p>}</section>
      </div>
      <section className="dashboard-orders"><h2>Đơn hàng gần đây</h2><OrderTable orders={data.recentOrders} admin /></section>
    </>
  }}</Resource></Page>
}
