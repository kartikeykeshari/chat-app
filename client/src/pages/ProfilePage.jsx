import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import assets from '../assets/assets';
import { AuthContext } from '../../context/AuthContext';

const ProfilePage = () => {

  const {authUser, updateProfile} = useContext(AuthContext)

  const [selectedImg, setSelectedImg] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const navigate = useNavigate();
  const [name, setName] = useState(authUser.fullName)
  const[bio, setBio] = useState(authUser.bio)

  useEffect(() => {
    if (!selectedImg) {
      setPreviewUrl('')
      return undefined
    }
    const objectUrl = URL.createObjectURL(selectedImg)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [selectedImg])

  const handleSubmit = async (e) =>{
    e.preventDefault();
    if(!selectedImg){
      if (await updateProfile({fullName: name.trim(), bio: bio.trim()})) navigate('/');
      return;
    }
    const reader = new FileReader();
    reader.readAsDataURL(selectedImg);
    reader.onload = async ()=>{
      const base64Image = reader.result;
      if (await updateProfile({profilePic: base64Image, fullName: name.trim(), bio: bio.trim()})) navigate('/');
    }
    reader.onerror = () => toast.error('Could not read this image')
  }

  return (
    <main className='flex min-h-screen items-center justify-center px-4 py-10'>
        <div className='grid w-full max-w-4xl overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(32,42,70,0.12)] md:grid-cols-[1.2fr_.8fr]'>
          <form onSubmit={handleSubmit}
          className='flex flex-col gap-5 p-7 sm:p-10'>
            <div><p className='text-sm font-bold uppercase tracking-[.12em] text-violet-700'>Account</p><h1 className='mt-2 text-2xl font-extrabold tracking-tight text-slate-900'>Profile details</h1><p className='mt-1 text-sm text-slate-500'>Make your profile feel like you.</p></div>
            <label htmlFor="avatar" className='flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 hover:border-violet-300 hover:bg-violet-50'>
              <input onChange={(e)=>setSelectedImg(e.target.files[0])}
              type="file" id="avatar" accept='.png, .jpg, .jpeg' hidden />
              <img src={previewUrl || authUser.profilePic || assets.avatar_icon} alt="Profile preview"
              className='h-14 w-14 rounded-full object-cover ring-2 ring-white shadow-sm'/>
              <span><span className='block text-sm font-semibold text-slate-800'>Update profile photo</span><span className='mt-1 block text-xs text-slate-500'>PNG or JPG, up to 2.5 MB</span></span>
            </label>
            <input 
            onChange={(e)=>setName(e.target.value)} value={name}
            type="text" required placeholder='Your name' aria-label='Your name' className='rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-violet-400 focus:outline-none focus:ring-4 focus:ring-violet-100'/>
            <textarea onChange={(e)=>setBio(e.target.value)} value={bio}
            placeholder='Write a short bio' aria-label='Profile bio' maxLength={280} required className="min-h-32 resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-violet-400 focus:outline-none focus:ring-4 focus:ring-violet-100"></textarea>

            <div className='flex gap-3'>
              <button type='button' onClick={()=>navigate('/')} className='flex-1 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50'>Cancel</button>
              <button type='submit' className="flex-1 rounded-xl bg-violet-600 py-3 text-sm font-bold text-white shadow-md shadow-violet-600/20 hover:bg-violet-700">Save changes</button>
            </div>
          </form>
          <div className='hidden flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_40%,#eee9ff_0%,#f7f8fc_68%)] p-10 text-center md:flex'>
            <img className='h-36 w-36 rounded-full object-cover ring-8 ring-white shadow-xl' src={previewUrl || authUser.profilePic || assets.avatar_icon} alt="" />
            <p className='mt-6 text-xl font-bold text-slate-800'>{name || 'Your name'}</p>
            <p className='mt-2 max-w-xs text-sm leading-6 text-slate-500'>{bio || 'Your bio will appear here.'}</p>
          </div>
        </div>
    </main>
  )
}

export default ProfilePage
