import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmButton, Empty, Page, Pagination, RequestError, Resource } from '../../components/common/UI.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { money } from '../../utils/format.js'

export default function ManageProducts() {
  const { notify } = useStore()
  const [filters, setFilters] = useState({ page: 1, visibility: 'all' })
  const [pending, setPending] = useState('')
  const request = useResource('/admin/products', filters)
  const categories = useResource('/admin/categories', { limit: 100 }, true)

  function search(event) {
    event.preventDefault()
    const values = Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value.trim()))
    setFilters({ ...values, page: 1 })
  }

  async function toggle(product) {
    setPending(product.id)
    try {
      if (product.isActive) await api.delete('/products/' + product.id)
      else await api.patch('/products/' + product.id, { isActive: true })
      notify(product.isActive ? 'Đã ẩn sản phẩm.' : 'Đã mở lại sản phẩm.')
      request.reload()
    } catch (error) { notify(error.message, 'error') } finally { setPending('') }
  }

  return <Page title="Quản lý sản phẩm" actions={<Link className="solid" to="/admin/products/new">Thêm sản phẩm</Link>}>
    <form className="toolbar" onSubmit={search}>
      <input name="q" type="search" aria-label="Tìm sản phẩm" placeholder="Tìm sản phẩm" />
      <select name="category" aria-label="Danh mục" disabled={categories.loading || Boolean(categories.error)}>
        <option value="">Mọi danh mục</option>{categories.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <select name="visibility" aria-label="Hiển thị" defaultValue="all">
        <option value="active">Đang bán</option><option value="inactive">Đã ẩn</option><option value="all">Tất cả</option>
      </select>
      <button className="solid">Tìm kiếm</button>
    </form>
    {categories.error && <RequestError error={categories.error} retry={categories.reload} />}
    <Resource request={request}>{(items, meta) => <>
      {!items.length ? <Empty title="Không tìm thấy sản phẩm" /> : <div className="panel table-panel"><table>
        <thead><tr><th>Sản phẩm</th><th>Giá</th><th>Tồn kho</th><th>Thao tác</th></tr></thead>
        <tbody>{items.map(product => <tr key={product.id}><td>{product.name}</td><td>{product.price == null ? 'Chờ cập nhật' : money(product.price)}</td><td>{product.stock}</td>
          <td><div className="button-row"><Link to={'/admin/products/' + product.id + '/edit'}>Sửa</Link>
            <ConfirmButton disabled={Boolean(pending) || product.price == null} message={(product.isActive ? 'Ẩn ' : 'Mở lại ') + product.name + '?'} onConfirm={() => toggle(product)}>{product.isActive ? 'Ẩn' : 'Mở lại'}</ConfirmButton>
          </div></td></tr>)}</tbody>
      </table></div>}
      <Pagination meta={meta} onPage={page => setFilters({ ...filters, page })} />
    </>}</Resource>
  </Page>
}
