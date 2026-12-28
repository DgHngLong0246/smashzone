import { useMemo, useState } from 'react'
import { Page } from '../../components/common/UI.jsx'
import { money, statusLabels, paymentLabels } from '../../utils/format.js'
import { range, ReportFilters, SalesReport } from '../admin/SalesReport.jsx'
import { summary } from './summary.js'
import snapshot from './snapshot.json'
import './demo.css'

const date = value => value.split('-').reverse().join('/')
const stock = [...snapshot.products].sort((a,b)=>a.stock-b.stock)
const tabs = ['Tổng quan','Tồn kho','Đơn hàng','Bán chạy']

export function Records({ tab, data }) {
  const [page,setPage] = useState(0)
  const [search,setSearch] = useState('')
  const rows = tab===1 ? stock.map(p=>[p.name,p.category,p.brand,p.stock])
    : tab===2 ? data.placed.map(o=>[o.code,date(o.placed),'Khách mẫu '+o.customer,o.items.map(([id,n])=>snapshot.products[id].name+' × '+n).join(', '),statusLabels[o.status],o.method,paymentLabels[o.payment],money(o.total)])
      : data.best.map(p=>[p.name,p.quantity,money(Math.round(p.amount))])
  const labels = [[],['Sản phẩm','Danh mục','Thương hiệu','Tồn kho'],
    ['Mã đơn','Ngày đặt','Khách hàng','Sản phẩm','Trạng thái','Phương thức','Thanh toán','Tổng tiền'],['Sản phẩm','Đã bán','Doanh thu']][tab]
  const filtered = rows.filter(row=>row.join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const pages = Math.max(1,Math.ceil(filtered.length/12))
  return <section className="panel demo-list">
    <label className="field">Tìm trong {tabs[tab].toLowerCase()} mô phỏng
      <input type="search" value={search} onChange={e=>{setPage(0);setSearch(e.target.value)}}/>
    </label>
    <div className="table-panel"><table><thead><tr>{labels.map(label=><th key={label}>{label}</th>)}</tr></thead>
      <tbody>{filtered.slice(page*12,page*12+12).map(row=><tr key={row[0]}>
        {row.map((value,i)=><td key={i}>{value}</td>)}</tr>)}</tbody></table></div>
    <div className="button-row">
      <button className="outline" disabled={!page} onClick={()=>setPage(page-1)}>Trước</button>
      <span>{page+1} / {pages} · {filtered.length} kết quả</span>
      <button className="outline" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>Sau</button>
    </div>
  </section>
}

export default function Demo() {
  const [tab,setTab] = useState(0)
  const [period,setPeriod] = useState(()=>range('annual',snapshot.asOf))
  const data = useMemo(()=>summary(snapshot,period),[period])
  return <Page title="SmashZone · Báo cáo demo">
    <p className="demo-note">Dữ liệu mô phỏng đến {date(snapshot.asOf)} · Chỉ xem. Các mốc thời gian tính từ ngày này. Doanh thu đã trừ giảm giá, loại phí vận chuyển và đơn hoàn tiền.</p>
    <div className="report-presets demo-tabs">{tabs.map((name,i)=>
      <button key={name} aria-pressed={tab===i} onClick={()=>setTab(i)}>{name}</button>)}</div>
    <div hidden={tab===1}><ReportFilters period={period} setPeriod={setPeriod} asOf={snapshot.asOf}/></div>
    {!data && tab!==1 ? <p role="alert">Chọn ngày bắt đầu trước hoặc bằng ngày kết thúc, tối đa 24 tháng.</p>
      : tab===0 ? <SalesReport data={data}/> : <Records key={tab+period.from+period.to} tab={tab} data={data}/>}
  </Page>
}
