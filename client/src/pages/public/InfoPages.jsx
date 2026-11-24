import { Link, useParams } from 'react-router-dom'
import { Empty, NotFound, Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { contact, policies } from '../../services/storeInfo.js'

export function Brands() {
  const request = useResource('/brands', { limit: 100 }, true)
  return <Page title="Thương hiệu"><Resource request={request}>{brands => brands.length
    ? <div className="brand-grid">{brands.map(brand => <Link key={brand.id} to={'/products?brand=' + brand.id}>{brand.name}</Link>)}</div>
    : <Empty title="Chưa có thương hiệu" />}</Resource></Page>
}
export function About() {
  return <Page title="Về SmashZone"><div className="panel info-copy"><p>SmashZone là cửa hàng dụng cụ cầu lông dành cho người mới tập, người chơi phong trào và người thi đấu.</p>
    <p>Danh mục gồm vợt, giày, quần áo, túi, cầu, dây cước và phụ kiện.</p><Link to="/products" className="solid">Khám phá sản phẩm</Link></div></Page>
}
export function Contact() {
  return <Page title="Liên hệ"><div className="panel info-copy">
    {contact.email && <p>Email · {contact.email}</p>}
    {contact.phone && <p>Điện thoại · {contact.phone}</p>}
    {contact.address && <p>Địa chỉ · {contact.address}</p>}
    {!Object.values(contact).some(Boolean) && <p>Thông tin liên hệ đang chờ cửa hàng xác nhận.</p>}
    <Link to="/account/orders" className="outline">Xem đơn hàng của tôi</Link></div></Page>
}

export function Policy() {
  const { slug } = useParams()
  if (!Object.hasOwn(policies, slug)) return <NotFound />
  const { label, body } = policies[slug]
  return <Page title={label}><div className="panel info-copy">
    {body ? <p className="whitespace-pre-line">{body}</p> : <p>Nội dung chính sách đang chờ cửa hàng xác nhận.</p>}
    {slug === 'payment' && <p>COD thanh toán khi nhận hàng. Khi VNPAY được bật, hãy theo dõi kết quả thanh toán tại đơn hàng của bạn.</p>}
    <Link className="outline" to="/contact">Liên hệ cửa hàng</Link>
  </div></Page>
}
