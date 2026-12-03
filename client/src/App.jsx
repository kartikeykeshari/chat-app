import { useContext } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import ProfilePage from './pages/ProfilePage'
import {Toaster} from "react-hot-toast"
import { AuthContext } from '../context/AuthContext'

const App = () => {
  const {authUser, isAuthLoading} = useContext(AuthContext)
  return (
    <div className="app-backdrop">
      <Toaster position="top-right" toastOptions={{ duration: 3500 }} />
      {isAuthLoading ? (
        <main className='app-session-loading' role='status' aria-live='polite'>
          <span className='auth-loading-spinner' aria-hidden='true' />
          <p>Restoring your session…</p>
        </main>
      ) : (
        <Routes>
          <Route path='/' element = {authUser ? <HomePage /> : <Navigate to="/login" replace />}/>
          <Route path='/login' element = {!authUser ? <LoginPage /> : <Navigate to="/" replace />}/>
          <Route path='/profile' element = {authUser ? <ProfilePage /> : <Navigate to="/login" replace />}/>
        </Routes>
      )}
    </div>
  )
}

export default App
