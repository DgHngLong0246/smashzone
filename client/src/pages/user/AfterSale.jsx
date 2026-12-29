import {api} from '../../services/api.js'
import {useCart} from '../../contexts/CartContext.jsx'
import {selectedStock} from '../../services/guestCart.js'
import {Link} from 'react-router-dom'
import {useState} from 'react'
import {createPortal,flushSync} from 'react-dom'
import {Action,Input,stages} from '../../components/DeliveryTools.jsx'
import {contact} from '../../services/storeInfo.js'
import {money,formatDateTime,paymentLabels} from '../../utils/format.js'

export default function AfterSale({order:o,admin,guest,reload}){
 const {add,pending,loading}=useCart()
 const [feedback,show]=useState('')
 async function buy(i){
   show('')
   try{
     const {data:p}=await api.get('/products/'+encodeURIComponent(i.product.slug))
     const variant=p.variants.find(v=>v.id===i.variantId)
     if(p.id!==i.productId||(i.variantId&&!variant)||selectedStock(p,i.variantId)<i.quantity)throw Error('Không đủ tồn kho cho phân loại đã mua.')
     if(!window.confirm('Thêm '+i.quantity+' × '+p.name+' '+(i.variantLabel||'')+' với đơn giá hiện tại '+money(variant?.price??p.price)+'? Dịch vụ căng dây được chọn lại khi thanh toán.'))return
     await add(p,i.variantId,i.quantity)
     show('Đã thêm vào giỏ hàng.')
   }catch(e){show(e.message)}
 }
 const [print,set]=useState(false)
 const s=o.shipment, member=!admin&&!guest
 const done=o.status==='DELIVERED'&&o.paymentStatus==='PAID'
 const base='orders/'+o.id
 function invoice(){
   flushSync(()=>set(true))
   try{window.print()}finally{set(false)}
 }
 return <section className="panel form-stack">
 {done&&<div><h2>Giao hàng thành công</h2><p>Cảm ơn bạn đã mua sắm tại SmashZone!</p><strong>{o.orderCode} · {o.paymentMethod} · Đã thanh toán {money(o.totalAmount)}</strong></div>}
 {feedback&&<p role="status">{feedback}</p>}
 {s&&<><h2>{stages[s.status]} · {s.tracking}</h2><p>Người giao · {s.driver.user.name} {s.eta&&' · Hẹn giao '+formatDateTime(s.eta)}</p></>}
 {admin&&!s&&o.reviewStage==='READY'&&<Link to="/admin/delivery">Phân công giao hàng →</Link>}
 <div className="button-row">
 <button className="outline" onClick={invoice}>In / lưu PDF phiếu mua hàng</button>
 {member && o.status==='DELIVERED' && !o.receivedAt && (
   o.history?.some(event=>event.action==='NOT_RECEIVED')
     ? <span role="status">Đã báo cửa hàng kiểm tra việc giao hàng.</span>
     : <Action title="Báo chưa nhận được hàng" path={base+'/missing'} reload={reload}>
         Bạn chưa nhận được đơn {o.orderCode}? Cửa hàng sẽ nhận thông báo để kiểm tra.
       </Action>
 )}
 </div>
 {done&&o.items.map(i=><div key={i.id} className="button-row"><strong>{i.productName} {i.variantLabel}</strong>
 {i.product&&<><Link to={'/products/'+i.product.slug}>Đánh giá sản phẩm</Link><button disabled={pending||loading} className="outline" onClick={()=>buy(i)}>Mua lại</button></>}
 {member&&<Action title="Yêu cầu đổi trả" path={base+'/returns'} reload={reload} body={v=>({...v,itemId:i.id,quantity:Number(v.quantity),reason:v.reason+' · '+v.description,description:undefined,image:v.image||undefined})}>
 <p>{i.productName} {i.variantLabel}</p>
 <Input name="kind" label="Yêu cầu" options={{EXCHANGE:'Đổi sản phẩm',REFUND:'Trả hàng hoàn tiền'}}/>
 <Input name="quantity" label="Số lượng" type="number" min="1" max={i.quantity} value={1}/>
 <Input name="reason" label="Lý do" options={{"Lỗi sản phẩm":"Lỗi sản phẩm","Sai phân loại":"Sai phân loại","Khác":"Khác"}}/><Input name="description" label="Mô tả" maxLength={450}/>
 <Input name="image" label="Liên kết ảnh HTTPS (nếu có)" type="url" required={false}/>
 </Action>}</div>)}
 {o.returns?.map(r=><p key={r.id}>{o.items.find(i=>i.id===r.itemId)?.productName} × {r.quantity} · {r.kind==='EXCHANGE'?'Đổi hàng':'Hoàn tiền'} · {stages[r.stage]} {r.resolution} {r.refund&&money(r.refund)}</p>)}
 {print&&createPortal(<article className="print-slip"><h1>⚡ SmashZone</h1><p>{Object.values(contact).filter(Boolean).join(' · ')}</p>
 <h2>Phiếu mua hàng {o.orderCode}</h2><p>{formatDateTime(o.createdAt)} · {s?.tracking}</p>{o.deliveredAt&&<p>Ngày giao {formatDateTime(o.deliveredAt)}</p>}
 <p>{o.recipientName} · {o.phone}<br/>{[o.shippingAddress,o.ward,o.province].filter(Boolean).join(', ')}</p>
 <hr/>{o.items.map(i=><p key={i.id}>{i.productName} {i.variantLabel} · {i.sku} · {money(i.unitPrice)} × {i.quantity} · {money(i.subtotal)}</p>)}<hr/>
 <p>Vận chuyển {money(o.shippingFee)} · Giảm giá {money(o.discount)}</p>
 <h2>Tổng cộng {money(o.totalAmount)}</h2><p>{o.paymentMethod} · {paymentLabels[o.paymentStatus]}</p>
 <p>Cảm ơn bạn đã mua sắm tại SmashZone!</p></article>,document.body)}
 </section>
}