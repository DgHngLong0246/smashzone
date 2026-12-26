import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, CircleCheckBig, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, RefreshCw, Send, ShieldCheck, Zap } from 'lucide-react'
import { z } from 'zod'
import { useStore } from '../../contexts/StoreContext.jsx'
import { Shuttle } from '../../components/layout/DecorativeBackground.jsx'
import { api } from '../../services/api.js'
import './recovery.css'

const fits = value => new TextEncoder().encode(value).length <= 72
export const newPassword = z.string().min(12, 'Mật khẩu cần ít nhất 12 ký tự.')
  .refine(value => value.trim() && fits(value), 'Nhập mật khẩu hợp lệ, tối đa 72 byte UTF-8.')
const address = z.string().trim().toLowerCase().max(254).email()
const steps = ['Email', 'Xác thực', 'Mật khẩu mới', 'Hoàn thành']
const titles = ['Quên mật khẩu?', 'Xác thực email', 'Tạo mật khẩu mới', 'Đặt lại mật khẩu thành công!']
const icons = [Mail, ShieldCheck, LockKeyhole, CircleCheckBig]
const empty = Array(6).fill('')

function CodeInputs({ digits, change, invalid }) {
  const cells = useRef([])
  function insert(i, text) {
    const numbers = text.replace(/\D/g, '').slice(0, 6)
    if (text && !numbers) return
    const start = numbers.length === 6 ? 0 : i
    const next = [...digits]
    next.splice(start, numbers.length || 1, ...(numbers || ['']))
    change(next.slice(0, 6))
    cells.current[Math.min(start + numbers.length, 5)].focus()
  }
  return <div className="otp-cells" role="group" aria-label="Mã xác thực">
    {digits.map((digit, i) => <input key={i} ref={node => { cells.current[i] = node }}
      aria-label={'Chữ số ' + (i+1)} aria-invalid={invalid} value={digit}
      inputMode="numeric" autoComplete={i ? 'off' : 'one-time-code'}
      onFocus={e => e.target.select()} onClick={e => e.target.select()}
      onChange={e => insert(i, e.target.value.length === 2 ? e.target.value.slice(-1) : e.target.value)}
      onPaste={e => { e.preventDefault(); insert(i, e.clipboardData.getData('text')) }}
      onKeyDown={e => {
        if (e.key === 'Backspace' && !digit && i) {
          e.preventDefault()
          insert(i-1, '')
        }
        if (e.key === 'ArrowLeft') cells.current[i-1]?.focus()
        if (e.key === 'ArrowRight') cells.current[i+1]?.focus()
      }} />)}
  </div>
}

function Secret({ label, value, change, invalid }) {
  const [visible, toggle] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return <div className="secret-field">
    <label className="field">{label}
      <input type={visible ? 'text' : 'password'} autoComplete="new-password" value={value}
        aria-invalid={invalid} onChange={e => change(e.target.value)} />
    </label>
    <button type="button" aria-label={(visible ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
      onClick={() => toggle(!visible)}><Icon size={19}/></button>
  </div>
}

function Strength({ value }) {
  const valid = newPassword.safeParse(value).success
  const score = !value ? 0 : !valid ? 1 : 2 + Number(value.length >= 16) + Number(/\d/.test(value) && /[^\w\s]/.test(value))
  return <div className="strength">
    <div><meter min="0" max="4" value={score} aria-label="Độ mạnh mật khẩu" />
      {['Độ mạnh', 'Yếu', 'Đạt', 'Khá', 'Mạnh'][score]}</div>
    {[[value.length >= 12, 'Ít nhất 12 ký tự'], [!!value.trim(), 'Không chỉ gồm khoảng trắng'],
      [!!value && fits(value), 'Tối đa 72 byte UTF-8']].map(([ok, text]) =>
      <span key={text} className={ok ? 'passed' : ''}><Check size={15}/>{text}</span>)}
  </div>
}

export default function PasswordReset() {
  const [step, setStep] = useState(0)
  const [email, setEmail] = useState('')
  const [digits, setDigits] = useState(empty)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deadline, setDeadline] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const grant = useRef('')
  const form = useRef(null)
  const { notify } = useStore()
  const navigate = useNavigate()
  const Icon = icons[step]
  const wait = Math.max(0, seconds - 240)
  const mismatch = !!confirm && password !== confirm
  const masked = (email[0] || '') + '•••' + email.slice(email.lastIndexOf('@'))

  useEffect(() => {
    form.current?.querySelector('input, a')?.focus({ preventScroll: true })
    if (step === 3) {
      const timer = setTimeout(() => navigate('/login', { replace: true }), 5000)
      return () => clearTimeout(timer)
    }
    if (step === 1) {
      const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((deadline-Date.now())/1000))), 500)
      return () => clearInterval(timer)
    }
  }, [step, deadline, navigate])

  function restart() {
    grant.current = ''
    setError('')
    setPassword('')
    setConfirm('')
    setDigits(empty)
    setStep(0)
  }

  async function submit(event, resend = false) {
    event.preventDefault()
    if (busy || step === 3) return
    setError('')
    setBusy(true)
    try {
      if (step === 0 || resend) {
        const parsed = address.safeParse(email)
        if (!parsed.success) throw new Error('Nhập địa chỉ email hợp lệ.')
        const { data } = await api.post(resend ? '/auth/resend-otp' : '/auth/forgot-password', { email: parsed.data })
        setEmail(parsed.data)
        setDigits(empty)
        setDeadline(Date.now() + 300000)
        setSeconds(300)
        setStep(1)
        if (resend) notify(data.message, 'warning')
      } else if (step === 1) {
        if (digits.join('').length !== 6) throw new Error('Vui lòng nhập đủ 6 chữ số.')
        const { data } = await api.post('/auth/verify-otp', { email, otp: digits.join('') })
        grant.current = data.token
        setDigits(empty)
        setStep(2)
        notify('Xác thực email thành công.')
      } else {
        const parsed = newPassword.safeParse(password)
        if (!parsed.success) throw new Error(parsed.error.issues[0].message)
        if (password !== confirm) throw new Error('Mật khẩu nhập lại chưa khớp.')
        await api.post('/auth/reset-password', { token: grant.current, newPassword: password })
        grant.current = ''
        setPassword('')
        setConfirm('')
        window.dispatchEvent(new Event('smashzone:session-expired'))
        setStep(3)
      }
    } catch (err) {
      setError(err.message)
      notify(err.message, 'error')
      if (step === 1 && !resend && form.current) {
        form.current.querySelector('input').focus()
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          form.current.querySelector('.otp-cells').animate({ transform: ['none','translateX(-5px)','translateX(5px)','none'] }, 240)
        }
      }
    } finally { setBusy(false) }
  }

  return <section className="recovery wrap" aria-labelledby="recovery-title">
    <div className="recovery-card">
      <div className="brand"><span className="brand-icon"><Zap size={16}/></span>Smash<span>Zone</span></div>
      <ol>{steps.map((label, i) => <li key={label} className={i < step ? 'passed' : ''}
        aria-current={i === step ? 'step' : undefined}><b>{i < step ? <Check size={16}/> : i+1}</b>{label}</li>)}</ol>
      <form key={step} ref={form} noValidate onSubmit={submit} aria-busy={busy}>
        <div className={'recovery-symbol' + (step === 3 ? ' passed' : '')}>
          <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true"><Shuttle /></svg>
          <Icon size={32}/>
        </div>
        <h1 id="recovery-title">{titles[step]}</h1>
        {step === 0 && <>
          <p>Nhập email đăng ký để nhận mã xác thực gồm 6 chữ số.</p>
          <label className="field">Email
            <input type="email" autoComplete="email" placeholder="ban@example.com" value={email} aria-invalid={!!error}
              onChange={e => { setEmail(e.target.value); setError('') }}/>
          </label>
        </>}
        {step === 1 && <>
          <p>Nếu tài khoản hợp lệ, hãy kiểm tra hộp thư và thư rác của <strong>{masked}</strong>.</p>
          <CodeInputs digits={digits} invalid={!!error} change={next => { setDigits(next); setError('') }}/>
          <small className={seconds ? '' : 'form-error'}>{seconds ? 'Mã hết hạn sau ' + Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0') : 'Mã đã hết hạn. Hãy gửi lại mã.'}</small>
        </>}
        {step === 2 && <>
          <Secret label="Mật khẩu mới" value={password} change={v => { setPassword(v); setError('') }}/>
          <Strength value={password}/>
          <Secret label="Nhập lại mật khẩu" value={confirm} invalid={mismatch} change={v => { setConfirm(v); setError('') }}/>
        </>}
        {(error || mismatch) && <div role="alert" className="form-error">{error || 'Mật khẩu nhập lại chưa khớp.'}</div>}
        {step === 3 ? <>
          <p>Bạn sẽ được chuyển đến trang đăng nhập sau 5 giây.</p>
          <Link className="solid" to="/login" replace>Đăng nhập ngay</Link>
        </> : <>
          <button className="solid" disabled={busy || (step === 1 && !seconds)}>
            {busy ? <LoaderCircle className="recovery-spin" size={19}/> : step === 0 ? <Send size={18}/> : <Icon size={18}/>}
            {['Gửi mã xác nhận', 'Xác nhận mã', 'Đặt lại mật khẩu'][step]}
          </button>
          {step === 1 && <button type="button" disabled={busy || wait > 0} onClick={e => submit(e,true)}>
            <RefreshCw size={16}/>Gửi lại mã{wait ? ' (' + wait + 's)' : ''}</button>}
          {step > 0 && <button type="button" disabled={busy} onClick={restart}>{step === 1 ? 'Thay đổi email' : 'Yêu cầu mã mới'}</button>}
          <Link to="/login"><ArrowLeft size={16}/>Quay lại đăng nhập</Link>
        </>}
      </form>
    </div>
  </section>
}
