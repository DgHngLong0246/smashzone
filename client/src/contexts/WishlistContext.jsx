import { createContext, useContext, useRef, useState } from 'react'
import { useResource } from '../hooks/useResource.js'
import { api } from '../services/api.js'
import { useAuth } from './AuthContext.jsx'
import { useStore } from './StoreContext.jsx'

const WishlistContext = createContext(null)

export function WishlistProvider({ children }) {
  const { user } = useAuth()
  const { notify } = useStore()
  const request = useResource(user ? '/shopping/wishlist' : null, { owner: user?.id, limit: 100 }, true)
  const active = useRef(false)
  const [pending, setPending] = useState(false)
  const ids = new Set(request.data?.map(product => product.id))

  async function toggle(productId) {
    if (active.current || !request.data) return
    const saved = ids.has(productId)
    const path = '/shopping/wishlist/' + encodeURIComponent(productId)
    active.current = true
    setPending(true)
    try {
      if (saved) await api.delete(path)
      else await api.put(path)
      request.reload()
      notify(saved ? 'Đã bỏ yêu thích.' : 'Đã lưu vào yêu thích.')
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      active.current = false
      setPending(false)
    }
  }

  return <WishlistContext.Provider value={{ request, ids, pending, toggle }}>{children}</WishlistContext.Provider>
}

export const useWishlist = () => useContext(WishlistContext)
