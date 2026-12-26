import { PasswordForm } from '../auth/ChangePassword.jsx'
import { useState } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Field, Page } from '../../components/common/UI.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import { applyFormError } from '../../services/api.js'

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Nhập ít nhất 2 ký tự.').max(100),
  phone: z.string().trim().refine(value => !value || /^(?:0|\+84)[0-9]{9}$/.test(value), 'Nhập số điện thoại Việt Nam hợp lệ.'),
})
export function Profile() {
  const { user, logout } = useAuth()
  const { notify } = useStore()
  const [pending, setPending] = useState(false)

  async function signOut() {
    setPending(true)
    try {
      await logout()
    } catch (error) { notify(error.message, 'error') } finally { setPending(false) }
  }

  return <Page title="Hồ sơ">
    <div className="panel profile"><dl><div><dt>Họ tên</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div>
      <div><dt>Số điện thoại</dt><dd>{user.phone || 'Chưa cập nhật'}</dd></div></dl>
      <div className="button-row"><Link className="solid" to="/account/settings">Sửa hồ sơ</Link>
        <button className="outline" disabled={pending} onClick={signOut}>Đăng xuất</button></div>
    </div>
  </Page>
}

const emailSchema = z.object({
  newEmail: z.string().trim().toLowerCase().email('Nhập địa chỉ email hợp lệ.').max(254, 'Email quá dài.'),
  currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại.').refine(value => new TextEncoder().encode(value).length <= 72, 'Mật khẩu tối đa 72 byte UTF-8.'),
})

function ChangeEmail() {
  const { user, changeEmail } = useAuth()
  const { notify } = useStore()
  const form = useForm({ resolver: zodResolver(emailSchema) })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = form

  async function submit(values) {
    if (values.newEmail === user.email) {
      form.setError('newEmail', { message: 'Email mới phải khác email hiện tại.' })
      return
    }
    try {
      await changeEmail(values)
      form.reset()
      notify('Đã đổi email. Lần sau hãy đăng nhập bằng email mới.')
    } catch (error) { applyFormError(form, error) }
  }

  return <form className="panel form-stack account-password" onSubmit={handleSubmit(submit)} noValidate>
    <h2>Đổi email</h2>
    <p>Email hiện tại <strong style={{ overflowWrap: 'anywhere' }}>{user.email}</strong></p>
    <Field label="Email mới" error={errors.newEmail}><input type="email" autoComplete="email" {...register('newEmail')} /></Field>
    <Field label="Mật khẩu hiện tại" error={errors.currentPassword}><input type="password" autoComplete="current-password" {...register('currentPassword')} /></Field>
    {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
    <button className="solid" disabled={isSubmitting}>{isSubmitting ? 'Đang lưu…' : 'Đổi email'}</button>
  </form>
}

export function Settings() {
  const { user, edit } = useAuth()
  const { notify } = useStore()
  const form = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name, phone: user.phone ?? '' } })
  const { register, handleSubmit, formState: { errors, isSubmitting } } = form
  async function submit(values) {
    try {
      await edit({ ...values, phone: values.phone || null })
      notify('Đã lưu hồ sơ.')
    } catch (error) { applyFormError(form, error) }
  }

  return <Page title="Cài đặt tài khoản">
    <form className="panel form-stack" onSubmit={handleSubmit(submit)} noValidate>
      <Field label="Họ tên" error={errors.name}><input autoComplete="name" {...register('name')} /></Field>
      <Field label="Số điện thoại" error={errors.phone}><input type="tel" autoComplete="tel" {...register('phone')} /></Field>
      {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
      <button className="solid" disabled={isSubmitting}>Lưu hồ sơ</button>
    </form>
    <ChangeEmail />
    <PasswordForm settings />
  </Page>
}
