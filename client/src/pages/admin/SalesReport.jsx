import { useEffect, useRef, useState } from 'react'
import { Wallet, ShoppingBag, Users, Package, Clock, TriangleAlert, Boxes, Tags, Receipt, TrendingUp, TrendingDown, CalendarDays, Banknote, ChartNoAxesCombined } from 'lucide-react'
import { money, statusLabels } from '../../utils/format.js'
import './sales-report.css'

const day = 86400000
const iso = date => new Date(date).toISOString().slice(0,10)
const integer = new Intl.NumberFormat('vi-VN')
const amounts = n => money(Math.round(n))
export function range(key, asOf) {
  const now = new Date(asOf || Date.now()+7*3600000)
  const to = iso(now)
  const dates = { month: to.slice(0,7)+'-01', year: to.slice(0,4)+'-01-01',
    annual: iso(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-11,1)) }
  return { from: dates[key] || iso(+now-(Number(key)-1)*day), to }
}

const options = [[1,'Hôm nay'],[7,'7 ngày qua'],[30,'30 ngày qua'],['month','Tháng này'],['year','Năm nay'],['annual','12 tháng gần nhất']]
export function ReportFilters({ period, setPeriod, asOf }) {
  const [active, setActive] = useState('annual')
  return <div className="report-filters panel">
    <div className="report-presets">{options.map(([key,name]) =>
      <button key={key} type="button" aria-pressed={active === key}
        onClick={() => {setPeriod(range(key, asOf)); setActive(key)}}>{name}</button>)}</div>
    <form key={JSON.stringify(period)} onSubmit={event => {
      event.preventDefault()
      setPeriod(Object.fromEntries(new FormData(event.currentTarget)))
      setActive('custom')
    }}>
      <label className="field">Từ ngày<input type="date" max={asOf} required name="from" defaultValue={period.from}/></label>
      <label className="field">Đến ngày<input type="date" max={asOf} required name="to" defaultValue={period.to}/></label>
      <button className="solid"><CalendarDays size={17}/>Xem báo cáo</button>
      <button type="button" className="outline" onClick={() => {setPeriod(range('annual', asOf)); setActive('annual')}}>Đặt lại</button>
    </form>
  </div>
}

function Total({ value, cash }) {
  const ref = useRef(null)
  const format = n => cash ? amounts(n) : integer.format(Math.round(n))
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let frame
    function update(time) {
      const fraction = Math.min(1, Math.max(0,(time-start)/480))
      ref.current.textContent = format(value*(1-(1-fraction)**3))
      if (fraction<1) frame = requestAnimationFrame(update)
    }
    frame = requestAnimationFrame(update)
    return () => cancelAnimationFrame(frame)
  },[value,cash])
  return <strong ref={ref}>{format(value)}</strong>
}

function Metrics({ data }) {
  const a = data.insights
  const change = +a.previous ? 100*(data.revenue/a.previous-1) : null
  const Trend = change < 0 ? TrendingDown : TrendingUp
  const stats = [
    ['Doanh thu trong kỳ',data.revenue,Wallet,'purple',true],
    ['Đơn hàng',data.orders,ShoppingBag,'pink'],
    ['Sản phẩm đã bán',a.units,Tags,'blue'],
    ['Thành viên khách hàng',data.users,Users,'mint'],
    ['Tổng doanh thu',a.lifetime,ChartNoAxesCombined,'purple',true],
    ['Doanh thu hôm nay',a.today,Banknote,'blue',true],
    ['Doanh thu tháng này',a.current,CalendarDays,'mint',true],
    ['Giá trị đơn trung bình',a.completed ? data.revenue/a.completed : 0,Receipt,'pink',true],
    ['Sản phẩm đang bán',data.products,Package,'pink'],
    ['Tồn kho hiện tại',data.stock,Boxes,'blue'],
    ['Đơn chờ xác nhận',data.pending,Clock,'orange'],
    ['Sắp hết hàng',data.lowStockCount,TriangleAlert,'orange'],
  ]
  return <div className="sales-metrics">{stats.map(([name,value,Icon,tone,cash],i) =>
    <article className={'panel metric '+tone} key={name}>
      <span><Icon size={19}/>{name}</span><Total value={value} cash={cash}/>
      {!i && (change === null ? <small>Kỳ trước chưa có doanh thu</small> :
        <small className={change<0?'negative':'positive'}><Trend size={15}/>{change.toFixed(1)}% so với kỳ trước</small>)}
      {i === 1 && <small>{data.delivered} hoàn tất · {data.cancelled} đã hủy</small>}
      {i === 2 && <small>{a.completed} đơn ghi nhận doanh thu</small>}
      {i === 11 && <small>Còn 1–10 · {data.outOfStock} hết hàng</small>}
    </article>)}</div>
}

function History({ data }) {
  const rows = data.monthlyRevenue
  const max = Math.max(1,...rows.map(row => +row.amount))
  const maxOrders = Math.max(1,...Object.values(data.insights.monthlyOrders))
  const [focus, select] = useState(rows.length-1)
  const active = rows[focus] || rows.at(-1)
  if (!active) return null
  const count = row => data.insights.monthlyOrders[row.month] || 0
  const point = (row,i) => [(i+.5)*600/rows.length, 172-156*row.amount/max]
  const line = rows.map(point).join(' ')
  return <section className="panel sales-history">
    <h2>Doanh thu và đơn hàng</h2>
    <div className="sales-focus"><b>{active.month}</b><strong>{amounts(active.amount)}</strong><span>{count(active)} đơn</span></div>
    <div className="sales-plot">
      <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="revenue-fill" x2="0" y2="1"><stop stopColor="#8954ef" stopOpacity=".45"/><stop offset="1" stopColor="#8954ef" stopOpacity=".02"/></linearGradient></defs>
        <polygon fill="url(#revenue-fill)" points={point(rows[0],0)[0]+',180 '+line+' '+point(rows.at(-1),rows.length-1)[0]+',180'}/>
        <polyline points={line} stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" fill="none"/>
      </svg>
      {rows.map((row,i) => <button type="button" key={row.month} aria-pressed={i===focus}
        title={row.month+' · '+amounts(row.amount)+' · '+count(row)+' đơn'} aria-label={row.month+' '+amounts(row.amount)+' '+count(row)+' đơn'}
        onMouseEnter={() => select(i)} onFocus={() => select(i)} onClick={() => select(i)}>
        <i style={{bottom:(180-point(row,i)[1])/1.8+'%'}}/>
        <b style={{height:count(row)/maxOrders*100+'%'}}/>
        <small>{rows.length<=12 || i%2===0 ? row.month.slice(5) : ''}</small>
      </button>)}
    </div>
  </section>
}

function StatusChart({ data }) {
  let start = 0
  const segments = Object.entries(data.statuses).map(([key,n],i) => {
    const from = start
    start += 100*n/(data.orders||1)
    const color = ['#fb923c','#5481f7','#9962f4','#10b79a','#eb5289'][i]
    return {color,n,name:statusLabels[key],stop:color+' '+from+'% '+start+'%'}
  })
  return <section className="panel sales-status"><h2>Trạng thái đơn</h2>
    <div className="sales-ring" style={{background:data.orders ? 'conic-gradient('+segments.map(s=>s.stop).join(',')+')' : 'var(--color-border)'}}>
      <b>{integer.format(data.orders)} đơn</b>
    </div>
    {segments.map(({name,n,color}) => <div key={name} title={name+' · '+n+' đơn'}>
      <i style={{background:color}}/>{name}<strong>{n} · {(100*n/(data.orders||1)).toFixed(1)}%</strong>
    </div>)}
  </section>
}

function Ranking({ title, rows, quantity=false }) {
  const value = row => +(quantity ? row.quantity : row.amount)
  return <section className="panel sales-rank"><h2>{title}</h2>
    {rows.length ? rows.map((row,i) => <div key={i} title={row.name+' · '+amounts(row.amount)}>
      <span>{row.name}</span><strong>{quantity ? row.quantity+' SP' : amounts(row.amount)}</strong>
      <i style={{width:100*value(row)/Math.max(1,value(rows[0]))+'%'}}/>
    </div>) : <p>Chưa có doanh thu trong kỳ.</p>}
  </section>
}

export function SalesReport({ data }) {
  const a = data.insights
  return <>
    {a.demo && <div className="sales-demo">Dữ liệu mô phỏng</div>}
    <Metrics data={data}/>
    <div className="sales-panels">
      <History key={data.monthlyRevenue.map(row=>row.month).join()} data={data}/><StatusChart data={data}/>
      <Ranking title="Doanh thu theo danh mục" rows={a.categories}/>
      <Ranking title="Thương hiệu bán chạy" rows={a.brands} quantity/>
      <Ranking title="Sản phẩm có doanh thu cao nhất" rows={a.topProducts.slice(0,10)}/>
      <Ranking title="Thành viên chi tiêu nhiều nhất" rows={a.customers}/>
    </div>
    <p className="sales-caption">Đơn hàng tính theo ngày đặt. Doanh thu tính theo ngày ghi nhận, phân bổ theo giá trị từng mặt hàng. So sánh với cùng số ngày liền trước.</p>
  </>
}
