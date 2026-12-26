import { useState } from 'react'
import { ConfirmButton, Empty, Page, Pagination, Resource } from '../../components/common/UI.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'

export default function ManageUsers() {
  const { user } = useAuth()
  const { notify } = useStore()
  const [filters, setFilters] = useState({ page: 1 })
  const [pending, setPending] = useState(false)
  const request = useResource('/admin/users', filters)

  function search(event) {
    event.preventDefault()
    setFilters({ q: new FormData(event.currentTarget).get('q').trim(), page: 1 })
  }

  async function toggle(account) {
    setPending(true)
    try {
      await api.patch('/admin/users/' + account.id + '/status', { isActive: !account.isActive })
      notify('Đã cập nhật tài khoản.')
      request.reload()
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }

  return <Page title="Quản lý người dùng">
    <form className="toolbar" onSubmit={search}>
      <input name="q" type="search" aria-label="Tìm theo tên hoặc email" placeholder="Tìm theo tên hoặc email" />
      <button className="solid">Tìm kiếm</button>
    </form>
    <Resource request={request}>{(items, meta) => <>
      {!items.length ? <Empty title="Không tìm thấy tài khoản" /> : <div className="panel table-panel"><table>
        <thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>{items.map(account => <tr key={account.id}><td><strong>{account.name}</strong><br />{account.email}{account.phone && <><br />{account.phone}</>}</td>
          <td>{account.role}</td><td>{account.isActive ? 'Hoạt động' : 'Đã khóa'}</td>
          <td>{account.id !== user.id && <ConfirmButton disabled={pending} message={(account.isActive ? 'Khóa ' : 'Mở khóa ') + account.name + '?'} onConfirm={() => toggle(account)}>{account.isActive ? 'Khóa' : 'Mở khóa'}</ConfirmButton>}</td>
        </tr>)}</tbody>
      </table></div>}
      <Pagination meta={meta} onPage={page => setFilters({ ...filters, page })} />
    </>}</Resource>
  </Page>
}
