import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Field, Loading, Page } from '../../components/common/UI.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { applyFormError } from '../../services/api.js'

const credentials = z.object({
  email: z.string().trim().email('Nhập địa chỉ email hợp lệ.').max(254),
  password: z.string().min(1, 'Nhập mật khẩu.').refine(value => new TextEncoder().encode(value).length <= 72, 'Mật khẩu tối đa 72 byte UTF-8.'),
})
const registration = credentials.extend({
  name: z.string().trim().min(2, 'Nhập ít nhất 2 ký tự.').max(100),
  password: credentials.shape.password.min(12, 'Mật khẩu cần ít nhất 12 ký tự.').refine(value => Boolean(value.trim()), 'Nhập mật khẩu hợp lệ.'),
  confirmPassword: z.string(),
}).refine(values => values.password === values.confirmPassword, { path: ['confirmPassword'], message: 'Mật khẩu nhập lại chưa khớp.' })

export default function AuthPage({ registering = false }) {
  const { login, register, user, loading } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const form = useForm({ resolver: zodResolver(registering ? registration : credentials) })
  const { errors, isSubmitting } = form.formState
  const next = account => state?.from || (account.role === 'ADMIN' ? '/admin' : '/account')

  async function submit({ confirmPassword: _confirmation, ...values }) {
    try {
      const account = await (registering ? register(values) : login(values))
      navigate(next(account), { replace: true })
    } catch (error) { applyFormError(form, error) }
  }

  if (loading) return <Loading />
  if (user) return <Navigate to={next(user)} replace />
  const title = registering ? 'Đăng ký' : 'Đăng nhập'
  return <Page title={title}><div className="panel auth-panel">
    <form className="form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
      {registering && <Field label="Họ tên" error={errors.name}><input autoComplete="name" {...form.register('name')} /></Field>}
      <Field label="Email" error={errors.email}><input type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field label="Mật khẩu" error={errors.password}><input type="password" autoComplete={registering ? 'new-password' : 'current-password'} {...form.register('password')} /></Field>
      {registering && <Field label="Nhập lại mật khẩu" error={errors.confirmPassword}><input type="password" autoComplete="new-password" {...form.register('confirmPassword')} /></Field>}
      {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button className="solid" disabled={isSubmitting}>{isSubmitting ? 'Đang xử lý…' : title}</button>
    </form>
    <div className="button-row auth-links">
      <Link to={registering ? '/login' : '/register'} state={state}>{registering ? 'Đã có tài khoản?' : 'Tạo tài khoản'}</Link>
      {!registering && <Link to="/forgot-password">Quên mật khẩu</Link>}
    </div>
  </div></Page>
}
