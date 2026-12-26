import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, LoaderCircle, Lock, Mail, ShieldCheck, Zap } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useStore } from '../../contexts/StoreContext.jsx'
import './change-password.css'

const fits = value => new TextEncoder().encode(value).length <= 72
const fields = {
  currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại.').refine(fits, 'Mật khẩu tối đa 72 byte UTF-8.'),
  newPassword: z.string().min(12, 'Mật khẩu cần ít nhất 12 ký tự.')
    .refine(value => value.trim() && fits(value), 'Không chỉ dùng khoảng trắng. Tối đa 72 byte UTF-8.'),
  confirmation: z.string().min(1, 'Nhập lại mật khẩu mới.'),
}
function schema(settings) {
  return z.object(settings ? fields : {
    email: z.string().trim().toLowerCase().email('Nhập email hợp lệ.').max(254, 'Email quá dài.'),
    ...fields,
  }).refine(v => v.newPassword !== v.currentPassword, {
    path: ['newPassword'], message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  }).refine(v => v.newPassword === v.confirmation, {
    path: ['confirmation'], message: 'Mật khẩu nhập lại chưa khớp.',
  })
}
const settingsSchema = schema(true)
const publicSchema = schema(false)

function Input({ name, label, icon: Icon, form, matched }) {
  const [visible, setVisible] = useState(false)
  const email = name === 'email'
  const error = form.formState.errors[name]
  const Toggle = visible ? EyeOff : Eye
  return <div className="field">
    <label htmlFor={'change-' + name}>{label}</label>
    <div className="password-input">
      <Icon size={18} aria-hidden="true"/>
      <input id={'change-' + name} type={email ? 'email' : visible ? 'text' : 'password'}
        autoComplete={email ? 'username' : name === 'currentPassword' ? 'current-password' : 'new-password'}
        placeholder={email ? 'ban@example.com' : name === 'newPassword' ? 'Ít nhất 12 ký tự' : ''}
        aria-invalid={!!error} aria-describedby={error ? name + '-error' : undefined}
        {...form.register(name)} />
      {matched && <CheckCircle2 className="password-match" size={18} aria-label="Mật khẩu khớp"/>}
      {!email && <button type="button" aria-label={(visible ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
        onClick={() => setVisible(!visible)}><Toggle size={18}/></button>}
    </div>
    {error && <small className="form-error" id={name + '-error'} role="alert">{error.message}</small>}
  </div>
}

function Strength({ value }) {
  const valid = fields.newPassword.safeParse(value).success
  const score = !value ? 0 : !valid ? 1 : 2 + Number(value.length >= 16) + Number(/\d/.test(value) && /[^\w\s]/.test(value))
  return <div className="password-strength" data-score={score}>
    {[1,2,3,4].map(i => <span key={i} className={i <= score ? 'filled' : ''}/>)}
    <small>{['Độ mạnh', 'Yếu', 'Đạt', 'Khá', 'Mạnh'][score]}</small>
  </div>
}

export function PasswordForm({ settings = false }) {
  const { changePassword } = useAuth()
  const { notify } = useStore()
  const navigate = useNavigate()
  const form = useForm({ resolver: zodResolver(settings ? settingsSchema : publicSchema) })
  const [next, confirmation] = form.watch(['newPassword','confirmation'])
  const { errors, isSubmitting } = form.formState

  async function submit(values) {
    try {
      await changePassword(values)
      notify('Đã đổi mật khẩu. Vui lòng đăng nhập lại.')
      if (!settings) navigate('/login', { replace: true })
    } catch (error) {
      form.setError('root', { message: error.message })
      notify(error.message, 'error')
    }
  }

  return <form className={'password-form form-stack' + (settings ? ' panel account-password' : '')}
    onSubmit={form.handleSubmit(submit)} noValidate aria-busy={isSubmitting}>
    {settings ? <h2>Đổi mật khẩu</h2> : <Input form={form} name="email" label="Email tài khoản" icon={Mail}/>}
    <Input form={form} name="currentPassword" label="Mật khẩu hiện tại" icon={Lock}/>
    <Input form={form} name="newPassword" label="Mật khẩu mới" icon={KeyRound}/>
    <Strength value={next || ''}/>
    <Input form={form} name="confirmation" label="Xác nhận mật khẩu mới" icon={ShieldCheck}
      matched={!!next && next === confirmation}/>
    {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
    <button className="solid" disabled={isSubmitting}>
      {isSubmitting ? <LoaderCircle size={19}/> : <ShieldCheck size={19}/>}
      {isSubmitting ? 'Đang xử lý…' : 'Đổi mật khẩu'}
    </button>
  </form>
}

export default function ChangePassword() {
  return <section className="password-page wrap" aria-labelledby="password-title">
    <div className="password-card">
      <div className="brand"><span className="brand-icon"><Zap size={16}/></span>Smash<span>Zone</span></div>
      <h1 id="password-title">Đổi mật khẩu</h1>
      <p>Sau khi đổi, bạn cần đăng nhập lại trên mọi thiết bị.</p>
      <PasswordForm/>
      <Link to="/login"><ArrowLeft size={16}/>Quay lại đăng nhập</Link>
    </div>
  </section>
}
