import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { Pagination, Resource } from '../../components/common/UI.jsx'

export function SaveProduct({ product }) {
  const { user } = useAuth()
  const { notify } = useStore()
  const location = useLocation()
  const [pending, setPending] = useState(false)
  const path = '/shopping/wishlist/' + product.id
  const status = useResource(user ? path : null, { owner: user?.id })
  const saved = status.data?.saved ?? false
  if (!user) return <Link className="outline" to="/login" state={{ from: location }}>Đăng nhập để lưu yêu thích</Link>
  async function save() {
    setPending(true)
    try {
      if (saved) await api.delete(path)
      else await api.put(path)
      status.reload()
      notify(saved ? 'Đã bỏ yêu thích.' : 'Đã lưu vào yêu thích.')
    } catch (error) { notify(error.message) } finally { setPending(false) }
  }
  return <button className="outline" type="button" aria-pressed={saved} disabled={pending || status.loading} onClick={save}>{saved ? 'Bỏ yêu thích' : 'Lưu yêu thích'}</button>
}

export default function ProductReviews({ productId }) {
  const { user } = useAuth()
  const { notify } = useStore()
  const [page, setPage] = useState(1)
  const [pending, setPending] = useState(false)
  const path = '/shopping/reviews/' + productId
  const request = useResource(path, { page })
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setPending(true)
    try {
      await api.put(path, { rating: Number(values.get('rating')), comment: values.get('comment') })
      notify('Đánh giá đã được gửi để duyệt.')
      form.reset()
      request.reload()
    } catch (error) { notify(error.message) } finally { setPending(false) }
  }
  return <section className="store-section">
    <div className="section-heading"><h2>Đánh giá sản phẩm</h2></div>
    <Resource request={request}>{(items, meta) => <div className="form-stack">
      <p>{meta.total ? meta.average.toFixed(1) + '/5 · ' + meta.total + ' đánh giá' : 'Chưa có đánh giá.'}</p>
      {items.map(item => <article key={item.id} className="panel form-stack">
        <strong>{item.user.name} · {item.rating}/5</strong><p className="break-words">{item.comment}</p>
      </article>)}
      <Pagination meta={meta} onPage={setPage} />
    </div>}</Resource>
    {user && <form className="panel form-stack" onSubmit={submit}>
      <h3>Viết đánh giá sau khi nhận hàng</h3>
      <label className="field">Điểm<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map(rating => <option key={rating} value={rating}>{rating} sao</option>)}</select></label>
      <label className="field">Bình luận<textarea name="comment" rows="3" required minLength="5" maxLength="1500" /></label>
      <button className="solid self-start" disabled={pending}>Gửi đánh giá</button>
    </form>}
  </section>
}
