import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { Empty, Resource, Page } from '../../components/common/UI.jsx'
import { ProductGrid } from '../../components/products/ProductCard.jsx'
import { formatDate, money } from '../../utils/format.js'
import { useStore } from '../../contexts/StoreContext.jsx'

export default function Offers() {
  const { offers } = useOutletContext()
  const { notify } = useStore()
  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('saving')
  const [max, setMax] = useState('')
  function save(code) {
    sessionStorage.setItem('sz.offer', code)
    notify('Đã lưu ' + code + '. Bấm Áp dụng tại bước đặt hàng.')
  }
  return <Page title="Khuyến mãi" actions={<Link className="outline" to="/products?promo=true&stock=available">Hàng đang giảm giá</Link>}>
    <Resource request={offers}>{({ deals, coupons }) => {
      const filtered = deals.filter(d => (!brand || d.product.brand?.name === brand) &&
        (!category || d.product.category.name === category) && (!max || Number(d.final) <= Number(max)))
        .sort((a,b) => sort === 'saving' ? b.saving - a.saving : a.final - b.final)
      return <div className="form-stack">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {deals.some(d => d.code === 'SZ-KHO') && <div className="panel form-stack"><h2>SZ-KHO</h2><p>Giảm theo tồn của từng mẫu và size. Mức giảm được tính lại khi đặt hàng.</p>
            <button className="solid" onClick={() => save('SZ-KHO')}>Lưu mã</button></div>}
          {coupons.map(c => <div className="panel form-stack" key={c.code}><h2>{c.code}</h2>
            <p>Giảm tối đa {c.percent ? c.percent + '%' : money(c.amount)} {c.maxDiscount && '· tối đa ' + money(c.maxDiscount)}</p>
            <p>Đơn từ {money(c.minOrder)} · đến hết {formatDate(+new Date(c.expiresAt)-1)}</p>
            <details><summary>Tồn từ {c.minStock} · {c.matches.length} mẫu/SKU phù hợp</summary>
              {c.matches.map((m,i) => <p key={i}>{m.name} {m.sku}</p>)}</details>
            <button className="outline" onClick={() => save(c.code)}>Lưu mã</button></div>)}
        </div>
        <h2>Ưu đãi cho từng sản phẩm</h2>
        <div className="toolbar">
          {[['brand','Thương hiệu',setBrand],['category','Danh mục',setCategory]].map(([k,label,set]) =>
            <label className="field" key={k}>{label}<select onChange={e => set(e.target.value)}><option value="">Tất cả</option>
              {[...new Set(deals.map(d => d.product[k]?.name).filter(Boolean))].map(v => <option key={v}>{v}</option>)}</select></label>)}
          <label className="field">Sắp xếp<select onChange={e => setSort(e.target.value)}>
            <option value="saving">Tiết kiệm nhiều nhất</option><option value="price">Giá thấp nhất</option>
          </select></label>
          <label className="field">Giá sau giảm tối đa<input type="number" min="0" onChange={e => setMax(e.target.value)} /></label>
        </div>
        {filtered.length ? <ProductGrid items={[...new Map(filtered.toReversed().map(d => [d.product.id,{ ...d.product, featured: d }])).values()].sort((a,b) => sort === 'saving' ? b.featured.saving - a.featured.saving : a.featured.final - b.featured.final)} />
          : <Empty title="Chưa có sản phẩm phù hợp"><Link to="/products">Xem tất cả sản phẩm</Link></Empty>}
      </div>
    }}</Resource>
  </Page>
}
