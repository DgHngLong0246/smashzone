import { useRef, useState } from 'react'
import { ConfirmButton, Empty, Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { useStore } from '../../contexts/StoreContext.jsx'
import { api } from '../../services/api.js'
import { money, formatDate } from '../../utils/format.js'

export function ManageCoupons() {
  const path = '/admin/shopping/coupons'
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [pending, setPending] = useState(false)
  const request = useResource(path, { page })
  const { notify } = useStore()
  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const percent = fields.get('type') === 'percent'
    const value = Number(fields.get('value'))
    setPending(true)
    try {
      await api.put(path + '/' + encodeURIComponent(fields.get('code').trim()), {
        percent: percent ? value : null, amount: percent ? null : value,
        minOrder: Number(fields.get('minOrder')), maxUses: Number(fields.get('maxUses')),
        expiresAt: fields.get('expiresAt'), isActive: fields.has('active'),
      })
      setEditing(null)
      request.reload()
      notify('Đã lưu mã ưu đãi.')
    } catch (error) { notify(error.fields?.[0]?.message ?? error.message, 'error') } finally { setPending(false) }
  }
  const expiresAt = editing?.expiresAt && new Date(new Date(editing.expiresAt).valueOf() + 7 * 3_600_000 - 1).toISOString().slice(0, 10)
  return <Page title="Mã ưu đãi" actions={<button type="button" className="outline" onClick={() => setEditing({})}>Thêm mã</button>}>
    {editing && <form key={editing.code ?? 'new'} className="panel form-stack" onSubmit={submit}>
      <label className="field">Mã<input name="code" defaultValue={editing.code} readOnly={Boolean(editing.code)} required pattern="[a-zA-Z0-9_-]{2,32}" /></label>
      <label className="field">Loại<select name="type" defaultValue={editing.amount ? 'amount' : 'percent'}><option value="percent">Phần trăm</option><option value="amount">Số tiền</option></select></label>
      <label className="field">Giá trị giảm<input name="value" type="number" min="0.01" step="0.01" required defaultValue={editing.percent ?? editing.amount} /></label>
      <label className="field">Giá trị đơn tối thiểu<input name="minOrder" type="number" min="0" step="0.01" required defaultValue={editing.minOrder ?? 0} /></label>
      <label className="field">Giới hạn lượt<input name="maxUses" type="number" min="1" required defaultValue={editing.maxUses} /></label>
      <label className="field">Dùng đến hết ngày<input name="expiresAt" type="date" required defaultValue={expiresAt} /></label>
      <label><input name="active" type="checkbox" defaultChecked={editing.isActive ?? true} /> Đang áp dụng</label>
      <div className="button-row"><button className="solid" disabled={pending}>Lưu mã</button><button type="button" className="outline" onClick={() => setEditing(null)}>Đóng</button></div>
    </form>}
    <Resource request={request}>{(items, meta) => <>
      {items.length ? <ul className="form-stack">{items.map(item => <li key={item.code} className="panel form-stack">
        <strong>{item.code} · {item.percent ? item.percent + '%' : money(item.amount)}</strong>
        <p>Đã dùng {item.used}/{item.maxUses} · {item.isActive ? 'Đang bật' : 'Đã tắt'}</p>
        <button type="button" className="outline self-start" onClick={() => setEditing(item)}>Sửa</button>
      </li>)}</ul> : <Empty title="Chưa có mã ưu đãi" />}
      <Pagination meta={meta} onPage={setPage} />
    </>}</Resource>
  </Page>
}

export function ManageReviews() {
  const [page, setPage] = useState(1)
  const [pending, setPending] = useState(false)
  const { notify } = useStore()
  const request = useResource('/admin/shopping/reviews', { page })
  async function moderate(review) {
    setPending(true)
    try {
      await api.patch('/admin/shopping/reviews/' + review.id, { approved: !review.approved })
      request.reload()
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }
  return <Page title="Đánh giá sản phẩm"><Resource request={request}>{(items, meta) => <>
    {items.length ? <ul className="form-stack">{items.map(review => <li className="panel form-stack" key={review.id}>
      <strong>{review.product.name} · {review.rating}/5</strong>
      <p>{review.user.name} · {formatDate(review.createdAt)} · {review.approved ? 'Đang hiển thị' : 'Đang ẩn'}</p>
      <p className="break-words">{review.comment}</p>
      <ConfirmButton disabled={pending} message="Cập nhật hiển thị đánh giá này?" onConfirm={() => moderate(review)}>{review.approved ? 'Ẩn' : 'Duyệt'}</ConfirmButton>
    </li>)}</ul> : <Empty title="Chưa có đánh giá" />}
    <Pagination meta={meta} onPage={setPage} />
  </>}</Resource></Page>
}

export function ManageBanners() {
  const path = '/admin/shopping/banners'
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [pending, setPending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState('')
  const imageField = useRef(null)
  const request = useResource(path, { page })
  const { notify } = useStore()

  async function upload(event) {
    const file = event.target.files[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      notify('Ảnh banner tối đa 5 MiB.', 'warning')
      event.target.value = ''
      return
    }
    const body = new FormData()
    body.append('images', file)
    setUploading(true)
    try {
      const { data } = await api.post('/admin/uploads/images', body, { timeout: 150000 })
      imageField.current.value = data[0].imageUrl
      setPreview(data[0].imageUrl)
    } catch (error) { notify(error.message, 'error') } finally { setUploading(false) }
  }

  async function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const body = { title: data.get('title'), imageUrl: data.get('imageUrl'), link: data.get('link'),
      sortOrder: Number(data.get('sortOrder')), isActive: data.has('isActive') }
    setPending(true)
    try {
      if (editing.id) await api.put(path + '/' + editing.id, body)
      else await api.post(path, body)
      setEditing(null)
      request.reload()
    } catch (error) { notify(error.fields?.[0]?.message ?? error.message, 'error') } finally { setPending(false) }
  }
  async function remove(id) {
    setPending(true)
    try {
      await api.delete(path + '/' + id)
      if (page > 1 && request.data.length === 1) setPage(page - 1)
      else request.reload()
      if (editing?.id === id) setEditing(null)
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }
  function open(banner) { setPreview(banner.imageUrl ?? ''); setEditing(banner) }
  return <Page title="Banner cửa hàng" actions={<button type="button" className="outline" disabled={uploading} onClick={() => open({})}>Thêm banner</button>}>
    {editing && <form key={editing.id ?? 'new'} className="panel form-stack" onSubmit={submit}>
      <label className="field">Tiêu đề<input name="title" defaultValue={editing.title} minLength="2" maxLength="120" required /></label>
      <label className="field">URL ảnh<input ref={imageField} name="imageUrl" defaultValue={editing.imageUrl}
        onBlur={event => setPreview(event.target.value.trim())} maxLength="2048" required /></label>
      <label className="field">Tải ảnh banner<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={uploading || pending} /></label>
      {/^(https:\/\/|\/(?!\/))/.test(preview) && <img src={preview} alt="Xem trước banner" className="aspect-video w-full max-w-lg rounded-xl object-cover" />}
      <label className="field">Đường dẫn trong cửa hàng<input name="link" defaultValue={editing.link ?? '/products'} maxLength="2048" required /></label>
      <label className="field">Thứ tự<input name="sortOrder" type="number" min="0" max="10000" defaultValue={editing.sortOrder ?? 100} required /></label>
      <label><input name="isActive" type="checkbox" defaultChecked={editing.isActive ?? true} /> Đang hiển thị</label>
      <div className="button-row"><button className="solid" disabled={pending || uploading}>Lưu banner</button>
        <button type="button" className="outline" disabled={uploading} onClick={() => setEditing(null)}>Đóng</button></div>
    </form>}
    <Resource request={request}>{(items, meta) => <>
      {items.length ? <ul className="form-stack">{items.map(item => <li key={item.id} className="panel form-stack">
        <strong>{item.title}</strong><p>{item.link} · Thứ tự {item.sortOrder} · {item.isActive ? 'Hiện' : 'Ẩn'}</p>
        <div className="button-row">
          <button className="outline" type="button" disabled={uploading} onClick={() => open(item)}>Sửa</button>
          <ConfirmButton disabled={pending || uploading} message="Xóa banner này?" onConfirm={() => remove(item.id)}>Xóa</ConfirmButton>
        </div>
      </li>)}</ul> : <Empty title="Chưa có banner" />}
      <Pagination meta={meta} onPage={setPage} />
    </>}</Resource>
  </Page>
}
