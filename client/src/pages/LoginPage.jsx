import { useContext, useState } from 'react'
import toast from 'react-hot-toast'
import assets from '../assets/assets'
import { AuthContext } from '../../context/AuthContext'

const PasswordInput = ({ value, onChange, placeholder, autoComplete, minLength, label }) => {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <label className='auth-field'>
      {label}
      <span className='relative block'>
        <input
          autoComplete={autoComplete}
          minLength={minLength}
          onChange={onChange}
          value={value}
          type={isVisible ? 'text' : 'password'}
          placeholder={placeholder}
          required
          className='password-input'
        />
        <button
          type='button'
          onClick={() => setIsVisible((visible) => !visible)}
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isVisible}
          title={isVisible ? 'Hide password' : 'Show password'}
          className='absolute inset-y-0 right-0 grid w-12 place-items-center border-0 bg-transparent text-slate-400 hover:text-violet-700'
        >
          <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'>
            {isVisible ? <><path strokeLinecap='round' strokeLinejoin='round' d='M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8' /><path strokeLinecap='round' strokeLinejoin='round' d='M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 5.5 9 7a9.7 9.7 0 01-2.1 3.1M6.2 6.2C3.9 7.7 2 10.5 2 12c0 1.5 3.5 7 10 7 1.2 0 2.3-.2 3.3-.6' /></> : <><path strokeLinecap='round' strokeLinejoin='round' d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z' /><circle cx='12' cy='12' r='3' /></>}
          </svg>
        </button>
      </span>
    </label>
  )
}

const LoginPage = () => {
  const [currState, setCurrState] = useState('Login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [bio, setBio] = useState('')
  const [signupStep, setSignupStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { login } = useContext(AuthContext)
  const isSignup = currState === 'Sign up'

  const onSubmitHandler = async (event) => {
    event.preventDefault()
    if (isSubmitting) return

    if (isSignup && signupStep === 1) {
      if (password.length < 6) {
        toast.error('Password must be at least 6 characters')
        return
      }
      if (password !== confirmPassword) {
        toast.error('Passwords do not match')
        return
      }
      setSignupStep(2)
      return
    }

    const credentials = { email: email.trim(), password }
    if (isSignup) {
      credentials.fullName = fullName.trim()
      credentials.confirmPassword = confirmPassword
      credentials.bio = bio.trim()
    }
    setIsSubmitting(true)
    try {
      await login(isSignup ? 'signup' : 'login', credentials)
    } catch (error) {
      toast.error(error.message || 'Unable to connect. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const switchMode = () => {
    setCurrState(isSignup ? 'Login' : 'Sign up')
    setSignupStep(1)
    setConfirmPassword('')
  }

  return (
    <main className='auth-page' aria-busy={isSubmitting}>
      <section className='auth-intro' aria-label='QuickChat introduction'>
        <div className='auth-brand'>
          <span className='auth-brand-mark'><img src={assets.logo_icon} alt='' className='h-7 w-7' /></span>
          <span className='auth-brand-name'>QuickChat</span>
        </div>
        <p className='auth-eyebrow'>Your people, closer</p>
        <h1 className='auth-headline'>Good conversations start here.</h1>
        <p className='auth-description'>A calm, simple space to catch up with friends, share a moment, and keep every conversation moving.</p>
        <div className='auth-points'>
          <div className='auth-point'><span className='auth-point-icon'>✓</span> Private, personal conversations</div>
          <div className='auth-point'><span className='auth-point-icon'>⌁</span> Share photos as you chat</div>
          <div className='auth-point'><span className='auth-point-icon'>◉</span> See when friends are around</div>
        </div>
      </section>

      <form onSubmit={onSubmitHandler} className='auth-card'>
        <h2>{isSignup ? (signupStep === 1 ? 'Create your account' : 'A little about you') : 'Welcome back'}</h2>
        <p className='auth-subtitle'>{isSignup ? (signupStep === 1 ? 'A few details and you’re ready to go.' : 'Let people know a little about you.') : 'Log in to pick up where you left off.'}</p>

        {isSignup && signupStep === 2 && (
          <button type='button' onClick={() => setSignupStep(1)} className='mb-5 border-0 bg-transparent p-0 text-sm font-semibold text-violet-700 hover:text-violet-900'>Back to account details</button>
        )}

        <div className='auth-fields'>
          {isSignup && signupStep === 1 && (
            <>
              <label className='auth-field'>Full name<input autoComplete='name' onChange={(event) => setFullName(event.target.value)} value={fullName} type='text' placeholder='Your name' required /></label>
              <label className='auth-field'>Email address<input autoComplete='email' onChange={(event) => setEmail(event.target.value)} value={email} type='email' placeholder='you@example.com' required /></label>
              <PasswordInput label='Password' autoComplete='new-password' minLength={6} onChange={(event) => setPassword(event.target.value)} value={password} placeholder='At least 6 characters' />
              <PasswordInput label='Confirm password' autoComplete='new-password' minLength={6} onChange={(event) => setConfirmPassword(event.target.value)} value={confirmPassword} placeholder='Enter your password again' />
            </>
          )}

          {!isSignup && <>
            <label className='auth-field'>Email address<input autoComplete='email' onChange={(event) => setEmail(event.target.value)} value={email} type='email' placeholder='you@example.com' required /></label>
            <PasswordInput label='Password' autoComplete='current-password' onChange={(event) => setPassword(event.target.value)} value={password} placeholder='Enter your password' />
          </>}

          {isSignup && signupStep === 2 && <label className='auth-field'>Your bio<textarea autoFocus onChange={(event) => setBio(event.target.value)} value={bio} rows={4} maxLength={280} placeholder='A short introduction' required /></label>}

          <button type='submit' disabled={isSubmitting} className='auth-submit disabled:cursor-wait disabled:opacity-70'>
            {isSubmitting ? 'Please wait…' : isSignup ? (signupStep === 1 ? 'Continue' : 'Create account') : 'Log in'}
          </button>
        </div>

        <p className='auth-switch'>
          {isSignup ? 'Already have an account?' : 'New to QuickChat?'}{' '}
          <button type='button' onClick={switchMode} disabled={isSubmitting}>{isSignup ? 'Log in' : 'Create an account'}</button>
        </p>
        <p className='auth-privacy'>By continuing, you agree to use QuickChat respectfully.</p>
      </form>
      {isSubmitting && <div className='auth-loading-overlay' role='status' aria-live='polite'>
        <div className='auth-loading-card'>
          <span className='auth-loading-spinner' aria-hidden='true' />
          <p className='auth-loading-title'>{isSignup ? 'Creating your account' : 'Signing you in'}</p>
          <p className='auth-loading-copy'>Please wait while we connect securely.</p>
        </div>
      </div>}
    </main>
  )
}

export default LoginPage
