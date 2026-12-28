import { ReportFilters, SalesReport, range } from './SalesReport.jsx'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { money } from '../../utils/format.js'
import { OrderList, OrderTable } from '../user/Orders.jsx'
import { combinedReport, sampleReport } from './reportSources.js'
import { Records as SampleOrders } from '../demo/Demo.jsx'

const tabs = ['Tổng quan', 'Tồn kho', 'Đơn hàng', 'Bán chạy']

function Records({ tab, period, sample }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const q = search.trim()
  const stock = tab === 1
  const request = useResource(stock ? '/products' : tab === 3 ? '/admin/dashboard' : null,
    stock ? { limit: 100 } : { ...period, products: 'all' }, stock)
  return <section className="panel form-stack min-w-0">
    <label className="field">Tìm trong {tabs[tab].toLowerCase()}
      <input type="search" maxLength={80} value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
        placeholder={tab === 2 ? 'Mã đơn, người nhận hoặc điện thoại' : stock ? 'Tên, danh mục hoặc thương hiệu' : 'Tên sản phẩm'} />
    </label>
    {tab === 2 ? <OrderList admin key={q} filters={{ ...period, q: q || undefined, limit: 12 }} />
      : <Resource request={request}>{data => {
        const rows = stock ? [...data].sort((a,b) => a.stock - b.stock)
          : [...combinedReport(data,sample).insights.topProducts].sort((a,b) => b.quantity - a.quantity || b.amount - a.amount)
        const matches = rows.filter(row => [row.name, row.category?.name, row.brand?.name].join(' ').toLowerCase().includes(q.toLowerCase()))
        const columns = stock ? ['Sản phẩm','Danh mục','Thương hiệu','Tồn kho'] : ['Sản phẩm','Đã bán','Doanh thu phân bổ']
        return <>
          <p>{matches.length} kết quả · {stock ? 'Tồn hiện tại của sản phẩm đang bán' : 'Theo đơn đã ghi nhận doanh thu trong kỳ'}</p>
          {matches.length > 0 && <div className="table-panel"><table>
            <thead><tr>{columns.map(title => <th key={title}>{title}</th>)}</tr></thead>
            <tbody>{matches.slice((page-1)*12,page*12).map((row,i) => <tr key={row.id ?? i}>
              {stock ? <><td><Link to={'/admin/products/'+row.id+'/edit'}>{row.name}</Link></td>
                <td>{row.category?.name}</td><td>{row.brand?.name ?? '—'}</td><td>{row.stock}</td></>
                : <><td>{row.name}</td><td>{row.quantity}</td><td>{money(Math.round(row.amount))}</td></>}
            </tr>)}</tbody>
          </table></div>}
          <Pagination meta={{ page, pages: Math.ceil(matches.length/12) }} onPage={setPage} />
        </>
      }}</Resource>}
  </section>
}

export default function Dashboard() {
  const [period, setPeriod] = useState(() => range('annual'))
  const [tab, setTab] = useState(0)
  const [mixed, setMixed] = useState(true)
  const sample = mixed ? sampleReport(period) : null
  const request = useResource(tab === 0 ? '/admin/dashboard' : null, mixed ? {...period, products:'all'} : period)
  const summary = useResource('/admin/orders/summary')
  return <Page title="Tổng quan cửa hàng">
    {summary.data && <Link className="panel block mb-4" to="/admin/orders">Xử lý đơn hàng · {summary.data.NEW ?? 0} mới · {summary.data.CONTACT ?? 0} cần liên hệ · {summary.data.overdue} quá hạn →</Link>}
    <section className="panel form-stack mb-4">
      <div className="report-presets">
        <button aria-pressed={mixed} onClick={() => setMixed(true)}>Tổng hợp · Thật + mô phỏng</button>
        <button aria-pressed={!mixed} onClick={() => setMixed(false)}>Chỉ dữ liệu thật</button>
      </div>
      {mixed && <p role="status">Báo cáo đồ án có dữ liệu mô phỏng. Tồn kho, tiền đã thu và đơn cần xử lý luôn lấy từ cửa hàng thật.</p>}
    </section>
    <div className="report-presets mb-4">{tabs.map((name,i) =>
      <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>{name}</button>)}</div>
    <div hidden={tab === 1}><ReportFilters period={period} setPeriod={setPeriod}/></div>
    {tab !== 0 ? <>
      {tab === 2 && <h2 className="mb-4">Đơn hàng thật</h2>}
      <Records tab={tab} period={period} sample={sample} key={[tab,period.from,period.to,mixed].join()} />
      {tab === 2 && sample && <section className="mt-6">
        <h2 className="mb-4">Lịch sử mô phỏng · {sample.orders} đơn trong kỳ · Chỉ xem</h2>
        <SampleOrders key={period.from+period.to} tab={2} data={sample} />
      </section>}
    </> : <Resource request={request}>{live => {
    const data = combinedReport(live, sample)
    return <>
      {sample && <div className="dashboard-grid mb-4">
        <section className="panel"><h2>Cửa hàng thật trong kỳ</h2><p>{live.orders} đơn · {money(live.revenue)} doanh thu</p><p>{live.users} tài khoản khách hàng</p></section>
        <section className="panel"><h2>Mô phỏng trong kỳ</h2><p>{sample.orders} đơn · {money(sample.revenue)} doanh thu</p><p>{sample.users} khách mẫu</p></section>
      </div>}
      {live.shippingFinance&&<section className="panel low-stock"><h2>Vận chuyển hiện tại</h2>
 <p>Chờ phân công {live.dispatch.ready} · Đang giao {live.dispatch.IN_TRANSIT||0} · Thành công {live.dispatch.DELIVERED||0} · Thất bại {live.dispatch.FAILED||0} · Hoàn kho {live.dispatch.RETURNED||0}</p>
 <h2>Dòng tiền thực tế</h2><ul>
 {Object.entries({outstanding:'COD còn phải thu trên vận đơn',received:'Shipper thu trong kỳ (gồm khoản cần kiểm tra)',placed:'Giá trị đơn đặt trong kỳ',shipping:'Phí giao hàng',settled:'COD đã đối soát trong kỳ',refunds:'Đã hoàn trong kỳ',holding:'COD chưa tất toán (gồm chênh lệch)',legacy:'COD cũ'}).map(([k,label])=><li key={k}>{label}<strong>{money(live.shippingFinance[k])}</strong></li>)}
 </ul><Link to="/admin/performance">Hiệu suất giao hàng →</Link></section>}
      <SalesReport data={data}/>
      <h2 className="mt-6 mb-4">Hoạt động thực tế của cửa hàng</h2>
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
  }}</Resource>}</Page>
}
