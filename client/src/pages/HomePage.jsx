import { useContext } from 'react'
import Sidebar from '../components/Sidebar'
import ChatContainer from '../components/ChatContainer'
import { ChatContext } from '../../context/ChatContext'

const HomePage = () => {

  const {selectedUser} = useContext(ChatContext);

  return (
    <main className='h-screen w-full p-3 sm:p-5 lg:p-7'>
        <div className='relative mx-auto grid h-full max-w-[1500px] grid-cols-1 overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_24px_80px_rgba(32,42,70,0.12)] md:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]'>
          <Sidebar />
          <ChatContainer />
        </div>
    </main>
  )
}

export default HomePage
