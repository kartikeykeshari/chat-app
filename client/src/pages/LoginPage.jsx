import { useContext, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import assets from '../assets/assets'
import { AuthContext } from '../../context/AuthContext'

const PasswordInput = ({ value, onChange }) => {
  const [isVisible, setIsVisible] = useState(false)
  return <span className='relative block'>
    <input autoComplete='current-password' onChange={onChange} value={value} type={isVisible ? 'text' : 'password'} placeholder='Enter your password' required className='password-input' />
    <button type='button' onClick={() => setIsVisible((visible) => !visible)} aria-label={isVisible ? 'Hide password' : 'Show password'} className='absolute inset-y-0 right-0 grid w-12 place-items-center border-0 bg-transparent text-slate-400 hover:text-violet-700'>
      <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'>
        {isVisible ? <><path strokeLinecap='round' strokeLinejoin='round' d='M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8' /><path strokeLinecap='round' strokeLinejoin='round' d='M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 5.5 9 7a9.7 9.7 0 01-2.1 3.1M6.2 6.2C3.9 7.7 2 10.5 2 12c0 1.5 3.5 7 10 7 1.2 0 2.3-.2 3.3-.6' /></> : <><path strokeLinecap='round' strokeLinejoin='round' d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z' /><circle cx='12' cy='12' r='3' /></>}
      </svg>
    </button>
  </span>
}

const LoginPage = () => {
  const [currState, setCurrState] = useState('Login')
  const [fullName, setFullName] = useState('')
  const [bio, setBio] = useState('')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [useEmailLogin, setUseEmailLogin] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [resendCountdown, setResendCountdown] = useState(0)
  const { login, requestPhoneOtp, verifyPhoneOtp } = useContext(AuthContext)
  const isSignup = currState === 'Sign up'

  useEffect(() => {
    if (resendCountdown <= 0) return undefined
    const timer = window.setTimeout(() => setResendCountdown((remaining) => remaining - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCountdown])

  const submitEmailLogin = async () => {
    setIsSubmitting(true)
    try {
      await login('login', { email: email.trim(), password })
    } finally {
      setIsSubmitting(false)
    }
  }

  const sendCode = async () => {
    if (isSubmitting) return
    if (isSignup && fullName.trim().length < 2) {
      toast.error('Enter your name to create an account')
      return
    }
    setIsSubmitting(true)
    try {
      if (await requestPhoneOtp({ phone, mode: isSignup ? 'signup' : 'login', fullName: fullName.trim() })) {
        setOtpSent(true)
        setResendCountdown(30)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const onSubmitHandler = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    if (!isSignup && useEmailLogin) {
      await submitEmailLogin()
      return
    }
    if (!otpSent) {
      await sendCode()
      return
    }

    if (!/^\d{4,9}$/.test(otp.trim())) {
      toast.error('Enter the verification code from your text message')
      return
    }
    setIsSubmitting(true)
    try {
      await verifyPhoneOtp({ phone, otp: otp.trim(), mode: isSignup ? 'signup' : 'login', fullName: fullName.trim(), bio: bio.trim() })
    } finally {
      setIsSubmitting(false)
    }
  }

  const switchMode = () => {
    setCurrState(isSignup ? 'Login' : 'Sign up')
    setOtpSent(false)
    setOtp('')
    setResendCountdown(0)
    setUseEmailLogin(false)
  }

  const editPhone = () => {
    setOtpSent(false)
    setOtp('')
    setResendCountdown(0)
  }

  return <main className='auth-page' aria-busy={isSubmitting}>
    <section className='auth-intro' aria-label='QuickChat introduction'>
      <div className='auth-brand'><span className='auth-brand-mark'><img src={assets.logo_icon} alt='' className='h-7 w-7' /></span><span className='auth-brand-name'>QuickChat</span></div>
      <p className='auth-eyebrow'>Your people, closer</p>
      <h1 className='auth-headline'>Good conversations start here.</h1>
      <p className='auth-description'>A calm, simple space to catch up with friends, share a moment, and keep every conversation moving.</p>
      <div className='auth-points'>
        <div className='auth-point'><span className='auth-point-icon'>✓</span> Private, personal conversations</div>
        <div className='auth-point'><span className='auth-point-icon'>⌁</span> Find friends by phone number</div>
        <div className='auth-point'><span className='auth-point-icon'>◉</span> Share photos and moments</div>
      </div>
    </section>

    <form onSubmit={onSubmitHandler} className='auth-card'>
      <h2>{isSignup ? 'Create your account' : useEmailLogin ? 'Log in with email' : otpSent ? 'Enter your code' : 'Welcome back'}</h2>
      <p className='auth-subtitle'>{isSignup ? 'Register with your phone number to get started.' : useEmailLogin ? 'Use your existing email and password.' : otpSent ? `We sent a verification code to ${phone}.` : 'Log in securely with a one-time code.'}</p>

      <div className='auth-fields'>
        {isSignup && <label className='auth-field'>Full name<input autoComplete='name' onChange={(event) => setFullName(event.target.value)} value={fullName} type='text' placeholder='Your name' required minLength={2} maxLength={80} disabled={otpSent} /></label>}

        {(!isSignup && useEmailLogin) ? <>
          <label className='auth-field'>Email address<input autoComplete='email' onChange={(event) => setEmail(event.target.value)} value={email} type='email' placeholder='you@example.com' required /></label>
          <label className='auth-field'>Password<PasswordInput onChange={(event) => setPassword(event.target.value)} value={password} /></label>
        </> : <>
          {!otpSent && <label className='auth-field'>Phone number<input autoComplete='tel' onChange={(event) => setPhone(event.target.value)} value={phone} type='tel' inputMode='tel' placeholder='+91 98765 43210' required pattern='\+?[0-9 ()-]{8,20}' /></label>}
          {otpSent && <div className='auth-otp-summary'><span className='auth-otp-phone'>{phone}</span><button type='button' onClick={editPhone}>Change number</button></div>}
          {otpSent && <label className='auth-field'>Verification code<input autoFocus autoComplete='one-time-code' inputMode='numeric' pattern='[0-9]{4,9}' maxLength={9} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))} value={otp} placeholder='Enter code' required /></label>}
          {isSignup && otpSent && <label className='auth-field'>Bio <span className='font-normal text-slate-400'> (optional)</span><textarea onChange={(event) => setBio(event.target.value)} value={bio} rows={3} maxLength={280} placeholder='A short introduction' /></label>}
        </>}

        <button type='submit' disabled={isSubmitting} className='auth-submit disabled:cursor-wait disabled:opacity-70'>
          {isSubmitting ? 'Please wait…' : !isSignup && useEmailLogin ? 'Log in' : otpSent ? 'Verify and continue' : 'Send verification code'}
        </button>
      </div>

      {otpSent && <div className='auth-resend-row'>
        <span>Didn’t receive a code?</span>
        <button type='button' onClick={sendCode} disabled={isSubmitting || resendCountdown > 0}>{resendCountdown > 0 ? `Resend in ${resendCountdown}s` : 'Resend code'}</button>
      </div>}
      <p className='auth-switch'>
        {isSignup ? 'Already have an account?' : 'New to QuickChat?'}{' '}
        <button type='button' onClick={switchMode} disabled={isSubmitting}>{isSignup ? 'Log in' : 'Create an account'}</button>
      </p>
      {!isSignup && <p className='auth-switch auth-secondary-switch'>
        {useEmailLogin ? 'Prefer a verification code?' : 'Have an existing email account?'}{' '}
        <button type='button' onClick={() => { setUseEmailLogin((value) => !value); setOtpSent(false); setOtp('') }} disabled={isSubmitting}>{useEmailLogin ? 'Use phone' : 'Use email'}</button>
      </p>}
      {!isSignup && !useEmailLogin && <p className='auth-phone-hint'>Use the full international number, including its country code.</p>}
      <p className='auth-privacy'>By continuing, you agree to use QuickChat respectfully.</p>
    </form>

    {isSubmitting && <div className='auth-loading-overlay' role='status' aria-live='polite'>
      <div className='auth-loading-card'><span className='auth-loading-spinner' aria-hidden='true' /><p className='auth-loading-title'>{otpSent ? 'Verifying your number' : useEmailLogin ? 'Signing you in' : 'Sending your code'}</p><p className='auth-loading-copy'>Please wait while we connect securely.</p></div>
    </div>}
  </main>
}

export default LoginPage
