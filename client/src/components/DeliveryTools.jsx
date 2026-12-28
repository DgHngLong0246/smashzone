import { useRef,useState } from 'react'
import { useStore } from '../contexts/StoreContext.jsx'
import { api } from '../services/api.js'

export const stages={ASSIGNED:'Chờ nhận',ACCEPTED:'Đã nhận đơn',PICKED_UP:'Đã lấy hàng',IN_TRANSIT:'Đang giao',FAILED:'Giao thất bại',RESCHEDULED:'Hẹn giao lại',RETURNING:'Đang hoàn',HANDOVER:'Chờ kho kiểm tra',RETURNED:'Đã hoàn kho',DELIVERED:'Giao thành công',PENDING:'Chờ đối soát',DISPUTED:'Chênh lệch',SETTLED:'Đã đối soát',REQUESTED:'Chờ duyệt',APPROVED:'Đã duyệt',REJECTED:'Từ chối',WAITING:'Chờ nhận hàng hoàn',RECEIVED:'Đã nhận hàng hoàn',INSPECTING:'Đang kiểm tra',REFUNDING:'Đang xử lý hoàn tiền',COMPLETED:'Hoàn tất'}
export const dateKey=v=>new Date(+new Date(v)+25200000).toISOString().slice(0,10)
export function Input({name,label,type='text',options,value,required=true,...props}){
  return <label className="field">{label}{options?<select name={name} required={required} defaultValue={value}>{Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:
    <input name={name} type={type} required={required} defaultValue={value} {...props}/>}</label>
}
export function Action({title,path,method='post',body=v=>v,children,reload,disabled=false}){
  const ref=useRef(null), guard=useRef(false)
  const [busy,set]=useState(false), [error,fail]=useState('')
  const {notify}=useStore()
  async function submit(e){
    e.preventDefault()
    if(guard.current)return
    guard.current=true;set(true);fail('')
    const form=e.currentTarget
    try{
      const payload=body(Object.fromEntries(new FormData(form)))
      const response=await api[method](path.startsWith('/')?path:'/delivery/'+path,payload)
      ref.current.close()
      form.reset()
      notify(response.data?.status==='DISPUTED'?'Đã ghi nhận chênh lệch, cần kiểm tra.':'Đã cập nhật.')
      reload?.()
    }catch(err){fail(err.fields?.[0]?.message||err.message)}
    finally{guard.current=false;set(false)}
  }
  return <><button className="solid" disabled={disabled||busy} onClick={()=>{fail('');ref.current.showModal()}}>{title}</button>
    <dialog className="dialog delivery-dialog" ref={ref} onCancel={e=>{if(busy)e.preventDefault()}}>
      <form className="form-stack" onSubmit={submit}><h2>{title}</h2>{children}
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="button-row"><button type="button" className="outline" disabled={busy} onClick={()=>ref.current.close()}>Đóng</button>
        <button className="solid" disabled={busy}>{busy?'Đang lưu…':'Xác nhận'}</button></div>
      </form>
    </dialog></>
}
export const conditions={GOOD:'Đủ điều kiện nhập lại kho',DAMAGED:'Hỏng · không cộng tồn'}
export const methods={CASH:'Tiền mặt',BANK:'Chuyển khoản'}
