import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useStore } from './StoreContext.jsx'
import { useAuth } from './AuthContext.jsx'
import { api } from '../services/api.js'
import { changeGuest, guestCart, guestLines, readGuest, saveGuest } from '../services/guestCart.js'
import { readCartExclusions, saveCartExclusions } from '../services/cartSelection.js'
import { cartLineKey } from '../utils/format.js'

const CartContext = createContext(null)
const shape = ({ items, ...cart }) => ({ ...cart, lines: items })
const empty = guestCart([])

export function CartProvider({ children }) {
  const { user, loading: authLoading, error: authError, reload: reloadAuth } = useAuth()
  const { notify } = useStore()
  const [guest, setGuest] = useState(guestLines)
  const [remote, setRemote] = useState(null)
  const [revision, setRevision] = useState(0)
  const [added, setAdded] = useState(0)
  const [pending, setPending] = useState(false)
  const activeMutation = useRef(false)
  const synchronization = useRef(null)
  const owner = user?.id
  const key = owner ? owner + ':' + revision : null
  const [selection, setSelection] = useState(null)
  const excluded = selection && selection.owner === owner ? selection.keys : readCartExclusions(owner)

  function updateExclusions(keys) {
    saveCartExclusions(owner, keys)
    setSelection({ owner, keys })
  }

  function setIncluded(line, included) {
    const lineKey = cartLineKey(line)
    const keys = excluded.filter(key => key !== lineKey)
    updateExclusions(included ? keys : [...keys, lineKey])
  }

  useEffect(() => {
    if (!owner) {
      synchronization.current = null
      setRemote(null)
      return
    }
    if (synchronization.current?.key !== key) {
      const draft = readGuest()
      const items = draft.lines.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity }))
      const promise = items.length
        ? api.post('/cart/merge', { items, mergeId: draft.mergeId }).then(({ data }) => {
          if (data.changes.some(item => item.appliedQuantity < item.quantity)) notify('Một số mặt hàng trong giỏ khách đã được điều chỉnh theo tồn kho.', 'warning')
          if (readGuest().mergeId === draft.mergeId) {
            const mergedKeys = new Set(draft.lines.map(cartLineKey))
            const guestExclusions = readCartExclusions()
            const accountExclusions = readCartExclusions(owner).filter(key => !mergedKeys.has(key))
            const keys = [...accountExclusions, ...guestExclusions.filter(key => mergedKeys.has(key))]
            updateExclusions(keys)
            saveCartExclusions(undefined, [])
            saveGuest([])
          }
          setGuest(guestLines())
          return data.cart
        })
        : api.get('/cart').then(({ data }) => data)
      synchronization.current = { key, promise }
    }
    let live = true
    synchronization.current.promise.then(
      data => { if (live) setRemote({ key, cart: shape(data) }) },
      error => { if (live) setRemote({ key, error }) },
    )
    return () => { live = false }
  }, [key, owner])

  const resolved = remote?.key === key ? remote : null
  const cart = owner ? (resolved?.cart ?? empty) : authLoading ? empty : guestCart(guest)
  const loading = authLoading || Boolean(owner && !resolved)
  const error = resolved?.error || authError

  function refresh() {
    if (authError) reloadAuth()
    else setRevision(value => value + 1)
  }

  async function mutate(work) {
    if (activeMutation.current || loading || error) throw new Error(error?.message ?? 'Giỏ hàng đang được cập nhật.')
    activeMutation.current = true
    setPending(true)
    try { return await work() } finally {
      activeMutation.current = false
      setPending(false)
    }
  }

  function commitGuest(lines) {
    saveGuest(lines)
    setGuest(lines)
  }

  async function add(product, variantId = null, quantity = 1) {
    await mutate(async () => {
      if (owner) {
        const { data } = await api.post('/cart/items', { productId: product.id, variantId, quantity })
        setRemote({ key, cart: shape(data) })
      } else {
        const existing = guestLines()
        const old = existing.find(item => item.productId === product.id && item.variantId === variantId)
        commitGuest(changeGuest(existing, product, variantId, (old?.quantity ?? 0) + quantity))
      }
    })
    setAdded(value => value + 1)
    notify('Đã thêm vào giỏ hàng.')
  }

  async function change(line, quantity) {
    return mutate(async () => {
      if (!owner) commitGuest(changeGuest(guestLines(), line.product, line.variantId, quantity))
      else {
        const path = '/cart/items/' + line.id
        const { data } = quantity ? await api.patch(path, { quantity }) : await api.delete(path)
        setRemote({ key, cart: shape(data) })
      }
      if (!quantity) setIncluded(line, true)
    })
  }

  function clearPurchased(items) {
    const used = new Map(items.map(i => [cartLineKey(i), i.quantity]))
    commitGuest(guestLines().map(line => ({ ...line, quantity: line.quantity - (used.get(cartLineKey(line)) ?? 0) }))
      .filter(line => line.quantity > 0))
  }

  async function checkout(values) {
    return mutate(async () => {
      if (!owner) {
        await api.post('/orders/guest/session')
        const { data } = await api.post('/orders/guest', values)
        clearPurchased(data.items)
        return data
      }
      const { data } = await api.post('/orders', values)
      setRevision(value => value + 1)
      return data
    })
  }

  return <CartContext.Provider value={{ ...cart, added, excluded, setIncluded, add, change, checkout, clearPurchased, loading, pending, error, refresh }}>{children}</CartContext.Provider>
}

export const useCart = () => useContext(CartContext)
