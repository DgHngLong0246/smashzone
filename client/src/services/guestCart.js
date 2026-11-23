const key = 'smashzone.guest-cart.v1'
export const selectedStock = (product, variantId) =>
  product.hasVariants ? (product.variants?.find(item => item.id === variantId)?.stock ?? 0) : product.stock

export function readGuest() {
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved)) return saveGuest(saved)
    if (Array.isArray(saved?.lines)) return saved
  } catch {
    // The store can still load if the browser blocks storage.
  }
  return { lines: [] }
}

export function saveGuest(lines) {
  const draft = lines.length ? { lines, mergeId: crypto.randomUUID() } : { lines }
  if (lines.length) localStorage.setItem(key, JSON.stringify(draft))
  else localStorage.removeItem(key)
  return draft
}

export const guestLines = () => readGuest().lines

export function changeGuest(lines, product, variantId, quantity) {
  const id = JSON.stringify([product.id, variantId])
  if (!quantity) return lines.filter(item => item.id !== id)
  if (quantity > Math.min(99, selectedStock(product, variantId))) throw new Error('Số lượng vượt quá tồn kho.')
  const variant = product.variants?.find(item => item.id === variantId)
  const line = { id, productId: product.id, product, variantId, variant, quantity, available: true }
  if (lines.some(item => item.id === id)) return lines.map(item => item.id === id ? line : item)
  if (lines.length >= 50) throw new Error('Giỏ hàng đã đạt giới hạn số dòng.')
  return [...lines, line]
}

export function guestCart(lines) {
  const cents = lines.reduce((sum, line) => sum + Math.round(Number(line.product.price) * 100) * line.quantity, 0)
  const shippingFee = cents > 0 && cents < 100_000_000 ? 30_000 : 0
  return { lines, subtotal: cents / 100, shippingFee, totalAmount: cents / 100 + shippingFee,
    count: lines.reduce((sum, line) => sum + line.quantity, 0) }
}
