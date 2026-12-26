import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Eye, GitCompareArrows, Maximize2, MoreHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useResource } from '../../hooks/useResource.js'
import { Loading, Resource } from '../common/UI.jsx'
import { ProductImage } from './ProductCard.jsx'

const Detail = lazy(() => import('../../pages/public/ProductDetail.jsx').then(module => ({ default: module.Detail })))

function Gallery({ product }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const touch = useRef(null)
  const count = product.images.length
  const viewport = useRef(null)

  const move = useCallback(step => {
    if (count < 2) return
    setIndex(i => (i + step + count) % count)
    setZoom(1)
    viewport.current.scrollTo(0, 0)
  }, [count])

  useEffect(() => {
    function arrows(event) {
      if (event.key === 'ArrowLeft') move(-1)
      if (event.key === 'ArrowRight') move(1)
    }
    window.addEventListener('keydown', arrows)
    return () => window.removeEventListener('keydown', arrows)
  }, [move])
  return <div className="gallery">
    <div className="gallery-window" ref={viewport}
      onTouchStart={e => { touch.current = e.touches[0] }}
      onTouchEnd={e => {
        if (!touch.current || zoom !== 1 || count < 2) return
        const dx = e.changedTouches[0].clientX - touch.current.clientX
        if (Math.abs(dx) > Math.max(45, Math.abs(e.changedTouches[0].clientY - touch.current.clientY))) move(dx < 0 ? 1 : -1)
      }}>
      <div style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
        <ProductImage product={product} index={index} sizes="200vw" />
      </div>
    </div>
    <div className="gallery-buttons">
      {count > 1 && <>
        <button aria-label="Ảnh trước" title="Ảnh trước" onClick={() => move(-1)}><ChevronLeft /></button>
        <span aria-live="polite">{index + 1} / {count}</span>
        <button aria-label="Ảnh tiếp" title="Ảnh tiếp" onClick={() => move(1)}><ChevronRight /></button>
      </>}
      <button aria-label="Thu nhỏ" title="Thu nhỏ" disabled={zoom <= 1} onClick={() => setZoom(zoom - .5)}><ZoomOut /></button>
      <button aria-label="Phóng to" title="Phóng to" disabled={zoom >= 3} onClick={() => setZoom(zoom + .5)}><ZoomIn /></button>
    </div>
  </div>
}

function Preview({ product, mode, close }) {
  const dialog = useRef(null)
  const request = useResource('/products/' + encodeURIComponent(product.slug))
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog className={'preview ' + mode} ref={dialog} aria-label={product.name}
    onClose={e => { if (!e.currentTarget.open) close() }}
    onClick={e => { if (e.target === e.currentTarget) dialog.current.close() }}>
    <div className="preview-inner">
      <button type="button" className="preview-close" title="Đóng" aria-label="Đóng" onClick={() => dialog.current.close()}><X /></button>
      <Resource request={request}>{item => mode === 'lightbox' ? <Gallery product={item} /> :
        <Suspense fallback={<Loading />}><Detail product={item} quick /></Suspense>}</Resource>
    </div>
  </dialog>
}

export default function ProductQuickActions({ product, compare }) {
  const [mode, setMode] = useState(null)
  const [open, setOpen] = useState(false)
  const actions = useRef(null)
  const root = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = e => { if (!root.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return <div ref={root} className="quick-tools" data-open={open} onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }} onKeyDown={e => {
    if (e.key === 'Escape' && !mode) { setOpen(false); actions.current.focus() }
  }}>
    <button className="more-tools" ref={actions} type="button" aria-label="Thao tác nhanh" title="Thao tác nhanh"
      aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal size={19} /></button>
    <div className="quick-buttons">
      <button type="button" aria-label="Xem nhanh" title="Xem nhanh" onClick={() => setMode('quick')}><Eye /></button>
      {compare && <button type="button" className="compare-icon" aria-label="So sánh" title="So sánh"
        aria-pressed={compare.checked} disabled={compare.disabled} onClick={compare.toggle}><GitCompareArrows /></button>}
      <button type="button" className="zoom-icon" aria-label="Phóng to ảnh" title="Phóng to ảnh" onClick={() => setMode('lightbox')}><Maximize2 /></button>
      <Link to={'/products/' + product.slug} aria-label="Xem chi tiết" title="Xem chi tiết"><ArrowUpRight /></Link>
    </div>
    {mode && <Preview product={product} mode={mode} close={() => setMode(null)} />}
  </div>
}
