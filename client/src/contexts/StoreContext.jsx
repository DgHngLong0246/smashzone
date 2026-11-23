import { createContext, useContext, useEffect, useRef, useState } from 'react'

const StoreContext = createContext(null)

export function StoreProvider({ children }) {
  const [notice, setNotice] = useState('')
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])

  function notify(message) {
    clearTimeout(timer.current)
    setNotice(message)
    timer.current = setTimeout(() => setNotice(''), 4000)
  }

  return <StoreContext.Provider value={{ notify }}>
    {children}
    <div className="toast-region" role="status" aria-live="polite">{notice && <span>{notice}</span>}</div>
  </StoreContext.Provider>
}

export const useStore = () => useContext(StoreContext)
