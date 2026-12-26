import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../services/api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ loading: true })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    api.get('/auth/me', { signal: request.signal }).then(
      ({ data }) => { if (!request.signal.aborted) setSession({ user: data }) },
      error => { if (!request.signal.aborted) setSession(error.status === 401 ? {} : { error }) },
    )
    const expire = () => setSession({})
    window.addEventListener('smashzone:session-expired', expire)
    return () => {
      request.abort()
      window.removeEventListener('smashzone:session-expired', expire)
    }
  }, [revision])

  async function authenticate(path, credentials) {
    const { data } = await api.post(path, credentials)
    setSession({ user: data })
    return data
  }

  async function logout() {
    await api.post('/auth/logout')
    setSession({ signedOut: true })
  }

  async function edit(values) {
    const { data } = await api.patch('/auth/me', values)
    setSession({ user: data })
  }

  async function changeEmail(values) {
    const { data } = await api.patch('/auth/change-email', values)
    setSession({ user: data })
  }

  async function changePassword(values) {
    if (values.email) await api.post('/auth/change-password', values)
    else await api.patch('/auth/change-password', values)
    setSession({ signedOut: true })
  }

  function reload() {
    setSession({ loading: true })
    setRevision(value => value + 1)
  }

  return <AuthContext.Provider value={{
    ...session, reload, logout, edit, changeEmail, changePassword,
    login: values => authenticate('/auth/login', values),
    register: values => authenticate('/auth/register', values),
  }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
