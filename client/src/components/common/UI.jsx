import { cloneElement, useId, useRef } from 'react'
import { PackageOpen } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Empty({ title, children }) {
  return <div className="empty"><PackageOpen size={32} aria-hidden="true" /><h2>{title}</h2>{children}</div>
}

export function Page({ title, children, actions }) {
  return <section className="wrap page"><div className="section-heading"><h1>{title}</h1>{actions}</div>{children}</section>
}

export function Field({ label, error, children }) {
  const errorId = useId()
  return <label className="field"><span>{label}</span>
    {error ? cloneElement(children, {
      'aria-invalid': true,
      'aria-describedby': [children.props['aria-describedby'], errorId].filter(Boolean).join(' '),
    }) : children}
    {error && <small id={errorId} role="alert">{error.message}</small>}
  </label>
}

export function ConfirmButton({ children, message, onConfirm, className = 'outline', disabled = false }) {
  const dialog = useRef(null)
  return <>
    <button type="button" className={className} disabled={disabled} onClick={() => dialog.current.showModal()}>{children}</button>
    <dialog ref={dialog} className="dialog">
      <form method="dialog">
        <h2>Xác nhận thao tác</h2><p>{message}</p>
        <div className="button-row"><button className="outline" autoFocus>Quay lại</button>
          <button type="button" className="solid" disabled={disabled} onClick={() => { dialog.current.close(); onConfirm() }}>Xác nhận</button></div>
      </form>
    </dialog>
  </>
}

export function NotFound() {
  return <Page title="Không tìm thấy trang"><Empty title="Đường dẫn này không tồn tại"><Link className="solid" to="/">Về trang chủ</Link></Empty></Page>
}

export function Loading() {
  return <div className="wrap page"><div className="skeleton" role="status" aria-label="Đang tải trang" /></div>
}

export function RequestError({ error, retry }) {
  return <div className="panel form-stack" role="alert">
    <p>{error.message}</p>{retry && <button type="button" className="solid" onClick={retry}>Thử lại</button>}
  </div>
}

export function Resource({ request, children }) {
  if (request.loading) return <Loading />
  if (request.error?.status === 404) return <NotFound />
  if (request.error) return <RequestError error={request.error} retry={request.reload} />
  return children(request.data, request.meta)
}

export function Pagination({ meta, onPage }) {
  if (!meta || (meta.page === 1 && meta.pages <= 1)) return null
  return <nav className="pagination items-center" aria-label="Phân trang">
    <button className="outline" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Trang trước</button>
    <span>Trang {meta.page} / {Math.max(meta.pages, 1)}</span>
    <button className="outline" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}>Trang sau</button>
  </nav>
}
