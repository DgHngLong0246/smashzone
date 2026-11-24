import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmButton, Empty, Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { ProductGrid } from '../../components/products/ProductCard.jsx'
import { useResource } from '../../hooks/useResource.js'
import { useStore } from '../../contexts/StoreContext.jsx'
import { api } from '../../services/api.js'

export function Wishlist() {
  const { notify } = useStore()
  const [page, setPage] = useState(1)
  const request = useResource('/shopping/wishlist', { page })
  async function remove(productId) {
    try {
      await api.delete('/shopping/wishlist/' + productId)
      if (page > 1 && request.data.length === 1) setPage(page - 1)
      else request.reload()
    } catch (error) { notify(error.message) }
  }
  return <Page title="Sản phẩm yêu thích"><Resource request={request}>{(items, meta) => <>
    {items.length ? <ProductGrid items={items} renderExtra={product => <button type="button" className="outline" onClick={() => remove(product.id)}>Bỏ yêu thích</button>} />
      : <Empty title="Danh sách yêu thích đang trống"><Link className="outline" to="/products">Khám phá sản phẩm</Link></Empty>}
    <Pagination meta={meta} onPage={setPage} />
  </>}</Resource></Page>
}

export function Addresses() {
  const { notify } = useStore()
  const [edit, setEdit] = useState(null)
  const [pending, setPending] = useState(false)
  const path = '/shopping/addresses'
  const request = useResource(path)
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const body = Object.fromEntries(fields)
    body.isDefault = fields.has('isDefault')
    setPending(true)
    try {
      if (edit?.id) await api.put(path + '/' + edit.id, body)
      else await api.post(path, body)
      setEdit(null)
      request.reload()
    } catch (error) { notify(error.message) } finally { setPending(false) }
  }
  async function remove(id) {
    setPending(true)
    try { await api.delete(path + '/' + id); request.reload() } catch (error) { notify(error.message) }
    finally { setPending(false) }
  }
  return <Page title="Sổ địa chỉ" actions={<button type="button" className="outline" onClick={() => setEdit({})}>Thêm địa chỉ</button>}>
    {edit && <form key={edit.id ?? 'new'} className="panel form-stack" onSubmit={submit}>
      <label className="field">Người nhận<input name="recipientName" required defaultValue={edit.recipientName} minLength="2" maxLength="100" /></label>
      <label className="field">Điện thoại<input name="phone" type="tel" required defaultValue={edit.phone} pattern="(0|\+84)[0-9]{9}" /></label>
      <label className="field">Địa chỉ<input name="shippingAddress" required defaultValue={edit.shippingAddress} minLength="5" maxLength="200" /></label>
      <label className="field">Tỉnh hoặc thành phố<input name="province" required defaultValue={edit.province} minLength="2" maxLength="100" /></label>
      <label><input name="isDefault" type="checkbox" defaultChecked={edit.isDefault} /> Đặt làm mặc định</label>
      <div className="button-row"><button className="solid" disabled={pending}>Lưu địa chỉ</button><button type="button" className="outline" onClick={() => setEdit(null)}>Đóng</button></div>
    </form>}
    <Resource request={request}>{items => !items.length ? <Empty title="Chưa có địa chỉ lưu" /> : <ul className="form-stack">
      {items.map(item => <li key={item.id} className="panel form-stack">
        <p><strong>{item.recipientName}</strong> · {item.phone}{item.isDefault && ' · Mặc định'}</p>
        <p>{item.shippingAddress}, {item.province}</p>
        <div className="button-row"><button className="outline" type="button" disabled={pending} onClick={() => setEdit(item)}>Sửa</button>
          <ConfirmButton disabled={pending} message="Xóa địa chỉ đã lưu?" onConfirm={() => remove(item.id)}>Xóa</ConfirmButton></div>
      </li>)}</ul>}</Resource>
  </Page>
}
