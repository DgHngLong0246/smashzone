import { useState } from 'react'
import { Page, Resource, Empty } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { useStore } from '../../contexts/StoreContext.jsx'
import { api } from '../../services/api.js'
import { money } from '../../utils/format.js'

const defaults = { minimum: 1, margin: 10, extra: 0, rates: [3,5,10,15,20], enabled: false, stack: false }
const tiers = ['1–5','6–15','16–30','31–50','51+']
function PricingTable({ rows, sales, reload }) {
  const [selected, select] = useState([])
  const [query, search] = useState('')
  const [mode, filter] = useState('')
  const [criteria, setCriteria] = useState({})
  const [preview, showPreview] = useState([])
  const [busy, setBusy] = useState(false)
  const { notify } = useStore()
  const group = rows.filter(r => selected.includes(r.key))
  const first = group[0]
  const rule = first?.rule ?? defaults
  const visible = rows.filter(r => (!criteria.category || criteria.category === r.category) &&
    (!criteria.brand || criteria.brand === r.brand) && r.stock >= (+criteria.stock || 0) &&
    (!criteria.profit || (r.current != null && +r.current <= +criteria.profit)) && [r.name,r.sku,r.brand,r.category].join(' ').toLowerCase().includes(query.toLowerCase()) &&
    (!mode || (mode === 'missing' && !r.cost) || (mode === 'high' && r.stock > 15) ||
     (mode === 'low' && r.cost && +r.capacity === 0) || (mode === 'deal' && +r.discount > 0) ||
     (mode === 'slow' && r.stock > 0 && !r.sold)))
  async function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const payload = group.map(r => ({ key: r.key, enabled: data.has('enabled'), stack: data.has('stack'),
      cost: r.bundle ? null : group.length === 1 ? Number(data.get('cost')) || null : Number(r.cost) || null,
      policy: { tiers: [0,1,2,3].map(i => +data.get('tier'+i)), fee: Math.round(Number(data.get('fee')) * 100), minStock: +data.get('minStock'),
        age: +data.get('age'), restocked: group.length === 1 ? data.get('restocked') || null : r.rule?.policy?.restocked ?? null,
        days: +data.get('days'), sold: +data.get('sold') },
      minimum: +data.get('minimum'), margin: +data.get('margin'), extra: +data.get('extra'),
      rates: tiers.map(t => +data.get(t)) }))
    if (payload[0].policy.tiers.some((v,i,a) => i && v <= a[i-1])) return notify('Ngưỡng tồn phải tăng dần.', 'error')
    if (payload.some(p => p.policy.fee + p.margin * 100 >= 10000)) return notify('Tổng phí và biên phải dưới 100%.', 'error')
    if (payload.some(p => p.policy.age && !p.policy.restocked)) return notify('Thiếu ngày nhập kho đã xác minh.', 'error')
    if (!payload[0].minimum && !payload[0].margin) return notify('Hãy đặt lợi nhuận hoặc biên tối thiểu dương.', 'error')
    if (event.nativeEvent.submitter?.value === 'preview') {
      setBusy(true)
      try { showPreview((await api.post('/admin/pricing/preview', payload)).data) }
      catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      return
    }
    if (payload.length > 1 && !preview.length) return notify('Hãy xem trước các dòng trước khi lưu hàng loạt.', 'error')
    if (!window.confirm('Áp dụng cùng chính sách cho ' + payload.length + ' dòng đã chọn?')) return
    setBusy(true)
    try {
      await api.put('/admin/pricing', payload)
      notify('Đã cập nhật chính sách giá.')
      showPreview([])
      select([])
      reload()
    } catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
  }
  return <div className="form-stack promo-admin">
    <section className="panel form-stack">
      <h2>Ưu đãi theo tồn kho</h2>
      <div className="promo-metrics">{[
        ['Sản phẩm còn hàng',new Set(rows.filter(r => r.stock).map(r => r.productId)).size],
        ['Đủ điều kiện SZ-KHO',new Set(rows.filter(r => +r.discount).map(r => r.productId)).size],
        ['Tồn trên 15',rows.filter(r => r.stock > 15).length],
        ['Còn hàng chưa bán',rows.filter(r => r.stock && !r.sold).length],
      ].map(([label,n]) => <div key={label}><strong>{n}</strong>{label}</div>)}</div>
      <p>{rows.filter(r => r.stock).length} mẫu/SKU còn hàng · {rows.filter(r => +r.discount).length} đang ưu đãi</p>
      <p>Vốn đã biết (không cộng lại combo) · {money(rows.reduce((a,r) => a + (r.bundle ? 0 : r.stock * r.cost),0))}</p>
      <p>{rows.filter(r => !r.cost).length} thiếu giá vốn · {rows.filter(r => r.cost && !+r.capacity).length} sát hoặc dưới ngưỡng</p>
      <p>Giảm dự kiến trên lượng tồn · {money(rows.reduce((a,r) => a + r.stock * r.discount,0))} (các combo có thể dùng chung tồn)</p>
      <p>Lãi dự kiến toàn kỳ của hàng đã giao và thu, trừ tiền hoàn, cộng vốn thu hồi · {money(sales.profit)}. Bỏ qua {sales.unknown} đơn thiếu giá vốn.</p>
      <small>SZ-KHO chỉ giảm khi đã bật và đủ giá vốn. Chi phí bổ sung tính trên mỗi đơn vị, chưa gồm phí phát sinh ngoài cấu hình. Mọi mã đều cần giá vốn và chính sách đã bật. Nhập chi phí cố định gồm cả hỗ trợ vận chuyển dự kiến trên mỗi sản phẩm.</small>
    </section>
    <div className="toolbar">
      <label className="field">Tìm theo mẫu, SKU, hãng, danh mục<input type="search" onChange={e => search(e.target.value)} /></label>
      {['category','brand'].map(k => <label className="field" key={k}>{k === 'category' ? 'Danh mục' : 'Thương hiệu'}
        <select onChange={e => setCriteria({...criteria,[k]:e.target.value})}><option value="">Tất cả</option>
          {[...new Set(rows.map(r => r[k]))].map(v => <option key={v}>{v}</option>)}</select></label>)}
      <label className="field">Tồn từ<input type="number" min="0" onChange={e => setCriteria({...criteria,stock:e.target.value})} /></label>
      <label className="field">Lãi hiện tại tối đa<input type="number" onChange={e => setCriteria({...criteria,profit:e.target.value})} /></label>
      <label className="field">Lọc<select onChange={e => filter(e.target.value)}><option value="">Tất cả</option>
        <option value="missing">Thiếu vốn</option><option value="high">Tồn trên 15</option><option value="slow">Còn hàng, chưa bán</option>
        <option value="low">Sát ngưỡng</option><option value="deal">Đang giảm</option></select></label>
      <button className="outline" onClick={() => {showPreview([]); select(visible.slice(0,100).map(r => r.key))}}>Chọn kết quả (tối đa 100)</button>
      <button className="outline" onClick={() => {showPreview([]); select([])}}>Bỏ chọn</button>
    </div>
    {first && <form onChange={() => showPreview([])} key={selected.join()} className="panel form-stack" onSubmit={submit}>
      <h2>Chính sách · {group.length === 1 ? first.name : group.length + ' dòng, giữ giá vốn từng dòng'}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {group.length === 1 && !first.bundle && <label className="field">Giá vốn (₫)<input name="cost" type="number" min="1" defaultValue={first.cost ?? ''} /></label>}
        {first.bundle && <p>Giá vốn combo tính từ từng thành phần.</p>}
        {Object.entries({extra:'Chi phí thêm (₫)',minimum:'Lãi tối thiểu (₫)',margin:'Biên tối thiểu (%)'}).map(([k,label]) =>
          <label className="field" key={k}>{label}<input required type="number" min="0" max={k==='margin'?99:999999999999} name={k} defaultValue={rule[k]} /></label>)}
        <label className="field">Phí thanh toán và phí theo doanh thu (%)<input name="fee" type="number" min="0" max="99.99" step="0.01" required defaultValue={(rule.policy?.fee ?? 0)/100} /></label>
        <label className="field">Tồn tối thiểu<input name="minStock" type="number" min="1" required defaultValue={rule.policy?.minStock ?? 1} /></label>
        {group.length === 1 && <label className="field">Ngày nhập gần nhất đã xác minh<input name="restocked" type="date" defaultValue={rule.policy?.restocked ?? ''} /></label>}
        <label className="field">Số ngày tồn tối thiểu<input name="age" type="number" min="0" required defaultValue={rule.policy?.age ?? 0} /></label>
        <label className="field">Điều kiện bán chậm<select name="days" defaultValue={rule.policy?.days ?? 0}>
          <option value="0">Không giới hạn</option>{[7,30,90].map(d => <option value={d} key={d}>{d} ngày gần đây</option>)}</select></label>
        <label className="field">Đã bán tối đa trong kỳ<input name="sold" type="number" min="0" required defaultValue={rule.policy?.sold ?? 0} /></label>
        {tiers.map((t,i) => <div className="form-stack" key={t}>
          {i < 4 ? <label className="field">Bậc {i+1} · tồn đến<input type="number" min="1" required name={'tier'+i} defaultValue={(rule.policy?.tiers ?? [5,15,30,50])[i]} /></label>
            : <p>Bậc 5 · trên ngưỡng cuối</p>}
          <label className="field">Bậc {i+1} · giảm (%)<input required type="number" name={t} min="0" max="100" defaultValue={rule.rates[i]} /></label>
        </div>)}
      </div>
      <label><input name="enabled" type="checkbox" defaultChecked={rule.enabled} /> Cho phép khuyến mãi và bật SZ-KHO</label>
      <label><input name="stack" type="checkbox" defaultChecked={rule.stack} /> Cho phép cộng ưu đãi trên giá đã giảm</label>
      <button className="outline" value="preview" disabled={busy}>Xem trước</button>
      {preview.map((r,i) => <p key={i}>{r.name} {r.sku} · giảm {money(r.discount)} · sau giảm {money(r.price-r.discount)} · lãi {r.profit == null ? 'chưa rõ' : money(r.profit)}</p>)}
      <button className="solid" disabled={busy}>Lưu chính sách cho {group.length} dòng</button>
    </form>}
    {!visible.length ? <Empty title="Không có kết quả" /> : <div className="panel table-panel"><table>
      <thead><tr>{['Mẫu / SKU','Tồn / đã bán','Vốn','Giá bán','Lãi trước / biên','Đề xuất / tối đa','Sau giảm','Lãi dự kiến','Trạng thái'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{visible.map(r => {
        const current = Number(r.current)
        return <tr key={r.key}>
          <td><label><input type="checkbox" checked={selected.includes(r.key)} onChange={e => { showPreview([]); select(e.target.checked ? [...selected,r.key].slice(0,100) : selected.filter(k => k !== r.key)) }} />
            {r.image && <img width="44" loading="lazy" src={r.image} alt="" />}{r.name} {r.sku}</label></td>
          <td>{r.stock} / {r.sold}</td><td>{r.cost ? money(r.cost) : '—'}</td><td>{r.price ? money(r.price) : '—'}</td>
          <td>{r.cost && r.price ? money(current) + ' / ' + (100*current/r.price).toFixed(1) + '%' : '—'}</td>
          <td>{money(r.proposal)} / {money(r.capacity)}</td><td>{r.price ? money(r.price-r.discount) : '—'}</td>
          <td>{r.profit != null ? money(r.profit) : '—'}</td>
          <td>{!r.stock ? 'Hết hàng' : !r.cost ? 'Thiếu vốn' : r.floor && +r.price < +r.floor ? 'Dưới giá sàn' : !r.rule?.enabled ? 'Tắt' : !+r.capacity ? 'Sát ngưỡng' : +r.discount ? 'Đang giảm' : 'Không áp dụng'}</td>
        </tr>
      })}</tbody></table></div>}
  </div>
}
export default function Promotions() {
  const [days,setDays] = useState('30')
  const request = useResource('/admin/pricing', { days })
  return <Page title="Giá vốn và ưu đãi tồn kho" actions={<label className="field">Số lượng bán
    <select value={days} onChange={e => setDays(e.target.value)}>{[7,30,90].map(n => <option key={n} value={n}>{n} ngày qua</option>)}</select></label>}><Resource request={request}>{data => <PricingTable {...data} reload={request.reload} />}</Resource></Page>
}
