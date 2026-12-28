import { Bell } from 'lucide-react'
import { useEffect,useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useStore } from '../contexts/StoreContext.jsx'
import { api } from '../services/api.js'
import { formatDateTime } from '../utils/format.js'
import './delivery.css'

export default function Notices({full=false}){
  const {user}=useAuth()
  const {notify}=useStore()
  const [list,set]=useState([])
  const [error,fail]=useState('')
  const [open,toggle]=useState(false)
  async function load(){
    try{set((await api.get('/delivery/notices')).data);fail('')}catch(e){fail(e.message)}
  }
  useEffect(()=>{
    load()
    const id=setInterval(()=>{if(!document.hidden)load()},45000)
    return ()=>clearInterval(id)
  },[user?.id])
  async function read(id){
    try{await api.patch('/delivery/notices',{id});await load()}catch(e){notify(e.message,'error')}
  }
  const total=list.filter(n=>!n.readAt).length
  const content=<section className="panel form-stack alerts">
    <h2>Thông báo · {total} chưa đọc</h2>
    {error && <button onClick={load}>{error} · Thử lại</button>}
    {!!total && <button className="outline" onClick={()=>read()}>Đánh dấu tất cả đã đọc</button>}
    {!list.length && <p>Chưa có thông báo.</p>}
    {list.slice(0,full?list.length:6).map(n=><Link key={n.id} onClick={()=>{toggle(false);if(!n.readAt)read(n.id)}} to={n.path}>
      {!n.readAt && <b>● </b>}{n.message}<small className="block">{formatDateTime(n.createdAt)}</small></Link>)}
    {!full && <Link className="solid" to={user.role==='SHIPPER'?'/shipper/notifications':'/notifications'} onClick={()=>toggle(false)}>Xem tất cả</Link>}
  </section>
  return full?content:<div className="bell" onKeyDown={e=>{if(e.key==='Escape')toggle(false)}}>
    <button aria-label={'Thông báo, '+total+' chưa đọc'} aria-expanded={open} onClick={()=>{toggle(!open);if(!open)load()}}><Bell size={20}/>{!!total && <sup>{total}</sup>}</button>
    {open && content}</div>
}
