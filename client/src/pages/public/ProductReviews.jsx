import { useState } from 'react'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { useResource } from '../../hooks/useResource.js'
import { api } from '../../services/api.js'
import { ConfirmButton, Pagination, Resource } from '../../components/common/UI.jsx'

export default function ProductReviews({ productId }) {
  const { user } = useAuth()
  const [page, setPage] = useState(1)
  const path = '/shopping/reviews/' + productId
  const request = useResource(path, { page })
  return <section className="store-section">
    <div className="section-heading"><h2>Đánh giá sản phẩm</h2></div>
    <Resource request={request}>{(items, meta) => <div className="form-stack">
      <p>{meta.total ? meta.average.toFixed(1) + '/5 · ' + meta.total + ' đánh giá' : 'Chưa có đánh giá.'}</p>
      {items.map(item => <article key={item.id} className="panel form-stack">
        <strong>{item.user.name} · {item.rating}/5 · Đã mua hàng</strong><p className="break-words">{item.comment}</p>
      </article>)}
      <Pagination meta={meta} onPage={setPage} />
    </div>}</Resource>
    {user && <OwnReview key={user.id} path={path} onChange={() => { setPage(1); request.reload() }} />}
  </section>
}

function OwnReview({ path, onChange }) {
  const { notify } = useStore()
  const request = useResource(path + '/mine')
  const [pending, setPending] = useState(false)
  async function save(values) {
    setPending(true)
    try {
      if (values) {
        const { data } = await api.put(path, values)
        notify(data?.approved ? 'Đánh giá đã được đăng.' : 'Đã lưu thay đổi. Đánh giá vẫn đang ẩn.')
      } else {
        await api.delete(path)
        notify('Đã xóa đánh giá.')
      }
      request.reload()
      onChange()
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }

  return <Resource request={request}>{({ eligible, review }) => {
    if (!eligible && !review) return <p>Chỉ khách đã nhận sản phẩm mới có thể đánh giá.</p>
    return <div className="panel form-stack">
      <form className="form-stack" onSubmit={event => {
        event.preventDefault()
        if (pending || !eligible) return
        const values = new FormData(event.currentTarget)
        save({ rating: Number(values.get('rating')), comment: values.get('comment') })
      }}>
        <h3>{review ? 'Đánh giá của bạn' : 'Viết đánh giá'}</h3>
        {review && <p>{review.approved ? 'Đang hiển thị' : 'Đang ẩn'}</p>}
        <label className="field">Điểm<select name="rating" defaultValue={review?.rating ?? 5} disabled={pending || !eligible}>{[5, 4, 3, 2, 1].map(rating => <option key={rating} value={rating}>{rating} sao</option>)}</select></label>
        <label className="field">Bình luận<textarea name="comment" rows="3" required minLength="5" maxLength="1500" defaultValue={review?.comment} disabled={pending || !eligible} /></label>
        {eligible && <button className="solid self-start" disabled={pending}>{review ? 'Lưu chỉnh sửa' : 'Gửi đánh giá'}</button>}
      </form>
      {review && <ConfirmButton className="outline self-start" disabled={pending} message="Xóa đánh giá của bạn?" onConfirm={() => save()}>Xóa đánh giá</ConfirmButton>}
    </div>
  }}</Resource>
}
