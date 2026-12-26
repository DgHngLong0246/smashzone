import { createContext, useContext, useEffect, useRef, useState } from 'react'

import { CircleCheck, CircleAlert, TriangleAlert } from 'lucide-react'

const StoreContext = createContext(null)
const icons = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert }

export function StoreProvider({ children }) {
  const [notice, setNotice] = useState(null)
  const Icon = icons[notice?.type]
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])

  function notify(message, type = 'success') {
    clearTimeout(timer.current)
    setNotice({ message, type })
    timer.current = setTimeout(() => setNotice(null), 4000)
  }

  return <StoreContext.Provider value={{ notify }}>
    {children}
    <div className="toast-region" role="status" aria-live="polite">
      {notice && <span data-type={notice.type}><Icon size={20} aria-hidden="true" />{notice.message}</span>}
    </div>
  </StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
