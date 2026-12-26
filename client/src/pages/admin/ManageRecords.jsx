import { useState } from 'react'
import { ConfirmButton, Empty, Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'

export default function ManageRecords({ collection }) {
  const { notify } = useStore()
  const [editing, setEditing] = useState(null)
  const [page, setPage] = useState(1)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const isCategory = collection === 'categories'
  const label = isCategory ? 'danh mục' : 'thương hiệu'
  const field = isCategory ? 'description' : 'logoUrl'
  const path = '/' + collection
  const request = useResource(isCategory ? '/admin/categories' : path, { page })

  function edit(record) {
    setEditing(record)
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const name = fields.get('name').trim()
    if (name.length < 2) { setError('Nhập tên có ít nhất 2 ký tự.'); return }
    const form = event.currentTarget
    setError('')
    setPending(true)
    try {
      const body = { name, [field]: fields.get(field).trim() || null }
      if (isCategory) Object.assign(body, {
        imageUrl: fields.get('imageUrl').trim() || null,
        isActive: fields.has('isActive'), sortOrder: Number(fields.get('sortOrder')),
      })
      if (editing) await api.patch(path + '/' + editing.id, body)
      else await api.post(path, body)
      form.reset()
      setEditing(null)
      request.reload()
      notify('Đã lưu ' + label + '.')
    } catch (failure) {
      setError(failure.fields?.[0]?.message ?? failure.message)
    } finally { setPending(false) }
  }

  async function remove(id) {
    setPending(true)
    try {
      await api.delete(path + '/' + id)
      if (editing?.id === id) edit(null)
      request.reload()
      notify('Đã xóa ' + label + '.')
    } catch (failure) { notify(failure.message, 'error') } finally { setPending(false) }
  }

  return <Page title={'Quản lý ' + label}>
    <form key={editing?.id ?? 'new'} className="panel form-stack record-form" onSubmit={submit}>
      <h2>{editing ? 'Sửa ' : 'Thêm '}{label}</h2>
      <label className="field">Tên<input name="name" defaultValue={editing?.name} required minLength="2" maxLength="150" /></label>
      <label className="field">{isCategory ? 'Mô tả' : 'URL logo'}<input name={field} type="text" defaultValue={editing?.[field]} maxLength={isCategory ? 500 : 2048} /></label>
      {isCategory && <>
        <label className="field">URL ảnh danh mục<input name="imageUrl" defaultValue={editing?.imageUrl} maxLength="2048" /></label>
        <label className="field">Thứ tự hiển thị<input type="number" name="sortOrder" min="0" max="10000" defaultValue={editing?.sortOrder ?? 100} required /></label>
        <label><input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} /> Hiển thị tại cửa hàng</label>
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row"><button className="solid" disabled={pending}>Lưu</button>{editing && <button type="button" className="outline" disabled={pending} onClick={() => edit(null)}>Hủy sửa</button>}</div>
    </form>
    <Resource request={request}>{(items, meta) => <>
      {!items.length ? <Empty title={'Chưa có ' + label} /> : <div className="panel table-panel"><table>
        <thead><tr><th>Tên</th><th>Đường dẫn</th><th>Thao tác</th></tr></thead>
        <tbody>{items.map(record => <tr key={record.id}><td>{record.name}{isCategory && !record.isActive && ' (đã ẩn)'}</td><td>{record.slug}</td>
          <td><div className="button-row"><button className="outline" disabled={pending} onClick={() => edit(record)}>Sửa</button>
            <ConfirmButton disabled={pending} message={'Xóa ' + record.name + '?'} onConfirm={() => remove(record.id)}>Xóa</ConfirmButton></div></td></tr>)}</tbody>
      </table></div>}
      <Pagination meta={meta} onPage={setPage} />
    </>}</Resource>
  </Page>
}
