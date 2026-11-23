import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Field, Page } from '../../components/common/UI.jsx'
import { api, applyFormError } from '../../services/api.js'

export const newPassword = z.string().min(12, 'Mật khẩu cần ít nhất 12 ký tự.')
  .refine(value => value.trim() && new TextEncoder().encode(value).length <= 72, 'Nhập mật khẩu hợp lệ, tối đa 72 byte UTF-8.')
const forgotSchema = z.object({ email: z.string().trim().email('Nhập địa chỉ email hợp lệ.').max(254) })
const resetSchema = z.object({ newPassword, confirmation: z.string() })
  .refine(values => values.newPassword === values.confirmation, { path: ['confirmation'], message: 'Mật khẩu nhập lại chưa khớp.' })

export default function PasswordReset({ reset = false }) {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [message, setMessage] = useState('')
  const form = useForm({ resolver: zodResolver(reset ? resetSchema : forgotSchema) })
  const { errors, isSubmitting } = form.formState
  const title = reset ? 'Đặt lại mật khẩu' : 'Quên mật khẩu'

  async function submit(values) {
    try {
      const { data } = reset
        ? await api.post('/auth/reset-password', { newPassword: values.newPassword, token })
        : await api.post('/auth/forgot-password', values)
      if (reset) window.dispatchEvent(new Event('smashzone:session-expired'))
      setMessage(reset ? 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập lại.' : data.message)
    } catch (error) { applyFormError(form, error) }
  }

  return <Page title={title}><div className="panel auth-panel">
    {message ? <p role="status">{message}</p> : reset && !/^[a-f0-9]{64}$/.test(token)
      ? <p role="alert">Liên kết không hợp lệ. <Link to="/forgot-password">Yêu cầu liên kết mới</Link></p>
      : <form className="form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
        {reset ? <>
          <Field label="Mật khẩu mới" error={errors.newPassword}><input type="password" autoComplete="new-password" {...form.register('newPassword')} /></Field>
          <Field label="Nhập lại mật khẩu" error={errors.confirmation}><input type="password" autoComplete="new-password" {...form.register('confirmation')} /></Field>
        </> : <Field label="Email" error={errors.email}><input type="email" autoComplete="email" {...form.register('email')} /></Field>}
        {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
        <button className="solid" disabled={isSubmitting}>{reset ? 'Lưu mật khẩu' : 'Gửi liên kết'}</button>
      </form>}
    <Link to="/login">Về trang đăng nhập</Link>
  </div></Page>
}
