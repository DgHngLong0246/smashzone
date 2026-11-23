import { Link } from 'react-router-dom'
import { Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { money } from '../../utils/format.js'
import { OrderTable } from '../user/Orders.jsx'

export default function Dashboard() {
  const request = useResource('/admin/dashboard')
  return <Page title="Tổng quan cửa hàng"><Resource request={request}>{data => {
    const stats = [
      ['Sản phẩm', data.products], ['Người dùng', data.users], ['Đơn hàng', data.orders],
      ['Doanh thu', money(data.revenue)], ['Đơn chờ xác nhận', data.pending], ['Sắp hết hàng', data.lowStockCount],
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
      <section className="dashboard-orders"><h2>Đơn hàng gần đây</h2><OrderTable orders={data.recentOrders} admin /></section>
    </>
  }}</Resource></Page>
}
