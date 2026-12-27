import { cartLineKey, unitPrice } from '../utils/format.js'

const keyFor = owner => 'smashzone.cart-excluded.' + (owner ?? 'guest')
const reviewStorageKey = 'smashzone.checkout-review'

function read(key, fallback) {
  try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback } catch { return fallback }
}

function write(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* Storage may be blocked by the browser. */ }
}

export function readCartExclusions(owner) {
  return read(keyFor(owner), [])
}

export function saveCartExclusions(owner, keys) {
  write(keyFor(owner), keys)
}

export function reviewLines(lines) {
  return Object.fromEntries(lines.map(line => [cartLineKey(line), {
    stock: line.variant?.stock ?? line.product.stock, price: Number(unitPrice(line)), quantity: line.quantity, available: line.available,
  }]))
}

export function saveCheckoutReview(selection, lines) {
  write(reviewStorageKey, { selection, lines: reviewLines(lines) })
}

export function readCheckoutReview(selection) {
  const review = read(reviewStorageKey, null)
  return review?.selection === selection ? review.lines : null
}
