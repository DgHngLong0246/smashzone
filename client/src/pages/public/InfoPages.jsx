import { Link } from 'react-router-dom'
import { Empty, Page, Resource } from '../../components/common/UI.jsx'
import { useResource } from '../../hooks/useResource.js'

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
  return <Page title="Liên hệ"><div className="panel info-copy"><p>Thông tin liên hệ cửa hàng sẽ được công bố khi SmashZone đưa cửa hàng vào hoạt động.</p>
    <Link to="/account/orders" className="outline">Xem đơn hàng của tôi</Link></div></Page>
}
