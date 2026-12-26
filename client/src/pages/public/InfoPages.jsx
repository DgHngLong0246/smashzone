import { Trophy } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Empty, NotFound, Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'
import { contact, policies } from '../../services/storeInfo.js'
import { freeShippingMinimum, money, standardShippingFee } from '../../utils/format.js'

export function Brands() {
  const request = useResource('/brands', { limit: 100 }, true)
  return <Page title={<span className="store-title" data-tone="gold"><span><Trophy size={23} aria-hidden="true" /></span>Thương hiệu</span>}><Resource request={request}>{brands => brands.length
    ? <div className="brand-grid">{brands.map(brand => <Link key={brand.id} to={'/products?brand=' + brand.id}>{brand.name}</Link>)}</div>
    : <Empty title="Chưa có thương hiệu" />}</Resource></Page>
}
export function About() {
  return <Page title="Về SmashZone"><div className="panel info-copy"><p>SmashZone là cửa hàng dụng cụ cầu lông dành cho người mới tập, người chơi phong trào và người thi đấu.</p>
    <p>Danh mục gồm vợt, giày, quần áo, túi, cầu, dây cước và phụ kiện.</p><Link to="/products" className="solid">Khám phá sản phẩm</Link></div></Page>
}
export function Contact() {
  return <Page title="Liên hệ"><div className="panel info-copy">
    {contact.email && <p>Email · <a href={'mailto:' + contact.email}>{contact.email}</a></p>}
    {contact.phone && <p>Điện thoại · <a href={'tel:' + contact.phone}>{contact.phone}</a></p>}
    {contact.address && <p>Địa chỉ · {contact.address}</p>}
    {!Object.values(contact).some(Boolean) && <p>Thông tin liên hệ đang chờ cửa hàng xác nhận.</p>}
    <Link to="/account/orders" className="outline">Xem đơn hàng của tôi</Link></div></Page>
}

export function Policy() {
  const { slug } = useParams()
  if (!Object.hasOwn(policies, slug)) return <NotFound />
  const { label, body } = policies[slug]
  return <Page title={label}><div className="panel info-copy">
    {slug === 'shipping' && <p>Phí vận chuyển {money(standardShippingFee)} cho đơn dưới {money(freeShippingMinimum)}.
      Miễn phí vận chuyển từ {money(freeShippingMinimum)} tiền hàng.</p>}
    {body?.trim() ? <p className="whitespace-pre-line">{body}</p>
      : <p>{slug === 'shipping' ? 'Thời gian giao dự kiến' : 'Nội dung chính sách'} chưa được cửa hàng công bố.</p>}
    {slug === 'payment' && <p>COD thanh toán khi nhận hàng. Các phương thức đang khả dụng sẽ hiển thị ở bước đặt hàng.</p>}
    <Link className="outline" to="/contact">Liên hệ cửa hàng</Link>
  </div></Page>
}
