import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 65_000,
})

api.interceptors.request.use(config => {
  if (!['get', 'head', 'options'].includes(config.method)) {
    config.headers.set('X-SmashZone-Request', '1')
  }
  return config
})

api.interceptors.response.use(response => {
  if (response.data?.success !== true) throw new Error('API chưa được kết nối. Vui lòng kiểm tra cấu hình máy chủ.')
  return response.data
}, failure => {
  if (axios.isCancel(failure)) throw failure
  const { status, data } = failure.response ?? {}
  const message = status && data?.message
    ? data.message
    : 'Không thể kết nối máy chủ. Vui lòng thử lại.'
  const error = Object.assign(new Error(message), { status, fields: data?.errors })
  if (status === 401 && !['/auth/login', '/auth/register', '/auth/me'].includes(failure.config?.url)) {
    window.dispatchEvent(new Event('smashzone:session-expired'))
  }
  throw error
})

export function applyFormError(form, error) {
  let hasField = false
  for (const issue of error.fields ?? []) {
    if (issue.field && Object.hasOwn(form.getValues(), issue.field)) {
      form.setError(issue.field, { type: 'server', message: issue.message })
      hasField = true
    }
  }
  if (!hasField || error.fields?.some(issue => !Object.hasOwn(form.getValues(), issue.field))) {
    form.setError('root', { message: error.message })
  }
}
