import { Page } from '../../components/common/UI.jsx'
import { OrderSearch } from '../user/Orders.jsx'

export default function ManageOrders() {
  return <Page title="Quản lý đơn hàng"><OrderSearch admin /></Page>
}
