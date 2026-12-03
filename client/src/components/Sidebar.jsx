import { useContext, useEffect, useState } from 'react'
import assets from '../assets/assets'
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { ChatContext } from '../../context/ChatContext';

const Sidebar = () => {

  const {getUsers, users, selectedUser, unseenMessages, setSelectedUser, setUnseenMessages } = useContext(ChatContext);

  const {axios, authUser, logout, onlineUsers} = useContext(AuthContext);

  const [input, setInput] = useState("");
  const [phoneMatch, setPhoneMatch] = useState(null);
  const [isPhoneSearching, setIsPhoneSearching] = useState(false);

  const navigate = useNavigate();

  const filteredUsers = input ? users.filter((user)=>user.fullName.toLowerCase().includes(input.toLowerCase())) : users;

  useEffect(()=>{
    getUsers();
  },[getUsers])

  useEffect(() => {
    if (input.replace(/\D/g, "").length < 8 || !/^\s*(\+|00)/.test(input)) {
      setPhoneMatch(null);
      setIsPhoneSearching(false);
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsPhoneSearching(true);
      try {
        const { data } = await axios.get("/api/messages/users/search", {
          params: { phone: input },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setPhoneMatch(data.user);
      } catch (error) {
        if (error.code !== "ERR_CANCELED") setPhoneMatch(null);
      } finally {
        if (!controller.signal.aborted) setIsPhoneSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [axios, input]);

  const visibleUsers = phoneMatch && !filteredUsers.some((user) => user._id === phoneMatch._id)
    ? [...filteredUsers, phoneMatch]
    : filteredUsers;

  return (
    <aside className={`h-full overflow-y-auto border-r border-slate-100 bg-slate-50/90 p-5 text-slate-800 ${selectedUser ? "max-md:hidden" : ''}`}>
        <div className='border-b border-slate-200/80 pb-5'>
          <div className='flex justify-between items-center'>
            <div className='flex items-center gap-2.5'>
              <img src={assets.logo_icon} alt="" className='h-9 w-9' />
              <div><p className='font-bold tracking-tight text-slate-900'>QuickChat</p><p className='text-xs text-slate-400'>Your conversations</p></div>
            </div>
            <div className='relative py-2 group'>
              <button type='button' aria-label='Open account menu' title={authUser?.fullName || 'Account'} className='h-10 w-10 overflow-hidden rounded-full border-2 border-white bg-white shadow-sm ring-1 ring-slate-200 hover:ring-violet-300'>
                <img src={authUser?.profilePic || assets.avatar_icon} alt={authUser?.fullName ? `${authUser.fullName}'s profile` : 'Profile'} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = assets.avatar_icon }} className='h-full w-full object-cover' />
              </button>
              <div className='absolute right-0 top-full z-20 hidden w-40 rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-xl group-hover:block group-focus-within:block'>
                <button type='button' onClick={()=>navigate('/profile')} className='w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50'>Edit profile</button>
                <button type='button' onClick={()=> logout()} className='w-full rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50'>Log out</button>
              </div>
            </div>
          </div>

          <label className='mt-5 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-sm focus-within:border-violet-300 focus-within:ring-4 focus-within:ring-violet-100'>
            <img src={assets.search_icon} alt='' className='w-4 opacity-50' />
            <input aria-label='Search people by name or phone number' onChange={(e)=>setInput(e.target.value)} type="search" className='min-w-0 flex-1 border-none bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400' placeholder='Name or +country code'/>
            </label>
        </div>

        <div className='flex flex-col gap-1 pt-4'>
          <p className='mb-2 px-2 text-xs font-bold uppercase tracking-[.12em] text-slate-400'>Messages</p>
          {visibleUsers.map((user, index)=>{
          return (
            <button type='button' onClick={() => {setSelectedUser(user); setUnseenMessages(prev=>({...prev, [user._id]:0}))}} key={index} className={`relative flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-white ${selectedUser?._id === user._id ? 'bg-white shadow-sm ring-1 ring-slate-200' : ''}`}>
              <div className='relative shrink-0'><img src={user?.profilePic || assets.avatar_icon} alt="" className='h-11 w-11 rounded-full object-cover ring-2 ring-white' />
                <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${onlineUsers.some(id => id.toString() === user._id.toString()) ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              </div>
              <div className='min-w-0 flex-1'>
                <p className='truncate text-sm font-semibold text-slate-800'>{user.fullName}</p>
                {
                  onlineUsers.some(id => id.toString() === user._id.toString())
                  ?
                  <span className='text-xs text-emerald-600'>Online</span>
                  :
                  <span className='text-xs text-slate-400'>Offline</span>
                }
              </div>
              
              {unseenMessages[user._id] > 0 && <span className='flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 text-[11px] font-bold text-white'>{unseenMessages[user._id]}</span>}
            </button>
          )})}
          {visibleUsers.length === 0 && <p className='px-3 py-8 text-center text-sm text-slate-400'>{isPhoneSearching ? 'Searching this number…' : input.replace(/\D/g, '').length >= 8 ? /^\s*(\+|00)/.test(input) ? 'No account uses this number yet.' : 'Include the country code, for example +91.' : 'No people found.'}</p>}
        </div>
    </aside>
  )
}

export default Sidebar
