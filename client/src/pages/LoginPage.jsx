import { useContext, useState } from 'react'
import toast from 'react-hot-toast'
import assets from '../assets/assets'
import { AuthContext } from '../../context/AuthContext'

const PasswordInput = ({ value, onChange, placeholder, autoComplete, minLength }) => {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <div className='relative'>
      <input
        autoComplete={autoComplete}
        minLength={minLength}
        onChange={onChange}
        value={value}
        type={isVisible ? 'text' : 'password'}
        placeholder={placeholder}
        required
        className='w-full p-3 pr-12 bg-black/15 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500'
      />
      <button
        type='button'
        onClick={() => setIsVisible((visible) => !visible)}
        aria-label={isVisible ? 'Hide password' : 'Show password'}
        aria-pressed={isVisible}
        title={isVisible ? 'Hide password' : 'Show password'}
        className='absolute inset-y-0 right-0 flex items-center px-3 text-gray-300 hover:text-white'
      >
        <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='w-5 h-5'>
          {isVisible ? (
            <>
              <path strokeLinecap='round' strokeLinejoin='round' d='M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8' />
              <path strokeLinecap='round' strokeLinejoin='round' d='M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 5.5 9 7a9.7 9.7 0 01-2.1 3.1M6.2 6.2C3.9 7.7 2 10.5 2 12c0 1.5 3.5 7 10 7 1.2 0 2.3-.2 3.3-.6' />
            </>
          ) : (
            <>
              <path strokeLinecap='round' strokeLinejoin='round' d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z' />
              <circle cx='12' cy='12' r='3' />
            </>
          )}
        </svg>
      </button>
    </div>
  )
}

const LoginPage = () => {
  const [currState, setCurrState] = useState('Sign up')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [bio, setBio] = useState('')
  const [signupStep, setSignupStep] = useState(1)
  const { login } = useContext(AuthContext)
  const isSignup = currState === 'Sign up'

  const onSubmitHandler = (event) => {
    event.preventDefault()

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
    login(isSignup ? 'signup' : 'login', credentials)
  }

  const switchMode = () => {
    setCurrState(isSignup ? 'Login' : 'Sign up')
    setSignupStep(1)
    setConfirmPassword('')
  }

  return (
    <div className='min-h-screen bg-cover bg-center flex items-center justify-center gap-8 sm:justify-evenly max-sm:flex-col backdrop-blur-2xl'>
      <img src={assets.logo_big} alt='Chat app' className='w-[min(30vw,250px)]' />

      <form onSubmit={onSubmitHandler} className='w-[min(90vw,420px)] border-2 bg-white/8 text-white border-gray-500 p-6 flex flex-col gap-5 rounded-lg shadow-lg'>
        <div className='flex items-center justify-between'>
          <h2 className='font-medium text-2xl'>
            {isSignup ? (signupStep === 1 ? 'Create your account' : 'A little about you') : 'Welcome back'}
          </h2>
          {isSignup && signupStep === 2 && (
            <button type='button' onClick={() => setSignupStep(1)} className='text-sm text-violet-300 hover:text-violet-200'>Back</button>
          )}
        </div>

        {isSignup && signupStep === 1 && (
          <>
            <input autoComplete='name' onChange={(event) => setFullName(event.target.value)} value={fullName} type='text' className='p-3 bg-black/15 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500' placeholder='Full name' required />
            <input autoComplete='email' onChange={(event) => setEmail(event.target.value)} value={email} type='email' placeholder='Email address' required className='p-3 bg-black/15 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500' />
            <PasswordInput autoComplete='new-password' minLength={6} onChange={(event) => setPassword(event.target.value)} value={password} placeholder='Password (at least 6 characters)' />
            <PasswordInput autoComplete='new-password' minLength={6} onChange={(event) => setConfirmPassword(event.target.value)} value={confirmPassword} placeholder='Confirm password' />
          </>
        )}

        {!isSignup && (
          <>
            <input autoComplete='email' onChange={(event) => setEmail(event.target.value)} value={email} type='email' placeholder='Email address' required className='p-3 bg-black/15 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500' />
            <PasswordInput autoComplete='current-password' onChange={(event) => setPassword(event.target.value)} value={password} placeholder='Password' />
          </>
        )}

        {isSignup && signupStep === 2 && (
          <textarea autoFocus onChange={(event) => setBio(event.target.value)} value={bio} rows={4} maxLength={280} className='p-3 bg-black/15 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500' placeholder='Write a short bio' required />
        )}

        <button type='submit' className='py-3 bg-gradient-to-r from-purple-400 to-violet-600 text-white rounded-md cursor-pointer hover:brightness-110'>
          {isSignup ? (signupStep === 1 ? 'Continue' : 'Create account') : 'Log in'}
        </button>

        <p className='text-sm text-gray-300 text-center'>
          {isSignup ? 'Already have an account?' : 'New to the chat app?'}{' '}
          <button type='button' onClick={switchMode} className='font-medium text-violet-300 hover:text-violet-200 underline underline-offset-2'>
            {isSignup ? 'Log in' : 'Create account'}
          </button>
        </p>
      </form>
    </div>
  )
}

export default LoginPage
