import { useEffect, useState } from 'react'
import { api } from '../services/api.js'

export function usePromotion(lines, member, stringing = [], buyQuantity, enabled = true) {
  const [code, setCode] = useState(() => sessionStorage.getItem('sz.apply') || '')
  const [version, refresh] = useState(0)
  const [result, update] = useState(null)
  const path = member ? '/shopping/coupon-preview' : '/orders/guest/quote'
  const signature = JSON.stringify({ version, code, stringing, buyQuantity,
    items: lines.map(({ id, productId, variantId, quantity, product, variant }) =>
      ({ id, productId, variantId, quantity, price: variant?.price ?? product.price, stock: variant?.stock ?? product.stock })) })
  const active = enabled && lines.length > 0 && lines.every(l => l.available)
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const { items, stringing, buyQuantity, code } = JSON.parse(signature)
    const body = member ? { itemIds: items.map(i => i.id), buyQuantity } :
      { guestItems: items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })) }
    async function fetchQuote(value) {
      return (await api.post(path, { ...body, stringing, code: value }, { signal: controller.signal })).data
    }
    const timer = setTimeout(async () => {
      const [best, selected] = await Promise.allSettled([fetchQuote('SZ-BEST'),
        code && code !== 'SZ-BEST' ? fetchQuote(code) : null])
      if (controller.signal.aborted) return
      const match = code === 'SZ-BEST' ? best : selected
      update({ signature, best: best.value?.couponCode ? best.value : null,
        data: match.value?.couponCode ? match.value : null,
        error: match.reason?.message ?? (code && !match.value?.couponCode ? 'Chưa có mã phù hợp.' : '') })
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [signature, path, member, active])
  function apply(next) {
    if (next) sessionStorage.setItem('sz.apply', next)
    else sessionStorage.removeItem('sz.apply')
    refresh(n => n + 1)
    setCode(next)
  }
  const current = active && result?.signature === signature ? result : null
  return { ...current, apply, code, pending: Boolean(active && code && !current) }
}
