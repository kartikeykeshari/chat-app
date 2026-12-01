import { useContext, useEffect, useRef, useState } from 'react'
import assets from '../assets/assets'
import { formatMessageTime } from '../lib/utils'
import { AuthContext } from '../../context/AuthContext'
import { ChatContext } from '../../context/ChatContext'
import toast from 'react-hot-toast'

const readImageAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('Could not read this image'))
  reader.readAsDataURL(file)
})

const ChatContainer = () => {
  const { messages, selectedUser, setSelectedUser, sendMessage, getMessages, setMessages, editMessage, deleteMessage } = useContext(ChatContext)
  const { authUser, onlineUsers } = useContext(AuthContext)
  const scrollEnd = useRef(null)
  const imageInput = useRef(null)
  const editImageInput = useRef(null)

  const [input, setInput] = useState('')
  const [selectedImage, setSelectedImage] = useState(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [editingMessageId, setEditingMessageId] = useState(null)
  const [editingText, setEditingText] = useState('')
  const [replacementImage, setReplacementImage] = useState(null)
  const [replacementPreviewUrl, setReplacementPreviewUrl] = useState('')
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [isMediaOpen, setIsMediaOpen] = useState(false)
  const sharedImages = messages.filter((message) => message.image)

  const handleSendMessage = async (event) => {
    event.preventDefault()
    const messageText = input.trim()
    if ((!messageText && !selectedImage) || isSending) return

    setIsSending(true)
    try {
      const messageData = {}
      if (messageText) messageData.text = messageText
      if (selectedImage) messageData.image = await readImageAsDataUrl(selectedImage)

      if (await sendMessage(messageData)) {
        setInput('')
        setSelectedImage(null)
        if (imageInput.current) imageInput.current.value = ''
      }
    } catch (error) {
      toast.error(error.message || 'Could not send this image')
    } finally {
      setIsSending(false)
    }
  }

  const handleSelectImage = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error('Select an image file')
      return
    }
    if (file.size > 2.5 * 1024 * 1024) {
      toast.error('Images must be smaller than 2.5 MB')
      return
    }

    setSelectedImage(file)
  }

  const handleSelectReplacementImage = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Select an image file')
      return
    }
    if (file.size > 2.5 * 1024 * 1024) {
      toast.error('Images must be smaller than 2.5 MB')
      return
    }
    setReplacementImage(file)
  }

  const startEditing = (message) => {
    setEditingMessageId(message._id)
    setEditingText(message.text || '')
    setReplacementImage(null)
    if (message.image && !message.text) editImageInput.current?.click()
  }

  const cancelEditing = () => {
    setEditingMessageId(null)
    setEditingText('')
    setReplacementImage(null)
    if (editImageInput.current) editImageInput.current.value = ''
  }

  const saveMessageEdit = async (message) => {
    if (isSavingEdit) return
    const changes = {}
    if (message.text !== undefined || editingText.trim()) changes.text = editingText.trim()
    if (replacementImage) {
      try {
        changes.image = await readImageAsDataUrl(replacementImage)
      } catch (error) {
        toast.error(error.message)
        return
      }
    }
    if (!Object.keys(changes).length) {
      toast.error('Choose a replacement image or change the text first')
      return
    }

    setIsSavingEdit(true)
    if (await editMessage(message._id, changes)) cancelEditing()
    setIsSavingEdit(false)
  }

  const handleDeleteMessage = async (message) => {
    const isOwnMessage = message.senderId === authUser?._id
    const prompt = isOwnMessage
      ? 'Delete this message for everyone?'
      : 'Delete this message for you?'
    if (!window.confirm(prompt)) return
    if (await deleteMessage(message._id) && editingMessageId === message._id) cancelEditing()
  }

  useEffect(() => {
    if (!selectedImage) {
      setImagePreviewUrl('')
      return undefined
    }

    const objectUrl = URL.createObjectURL(selectedImage)
    setImagePreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [selectedImage])

  useEffect(() => {
    if (!replacementImage) {
      setReplacementPreviewUrl('')
      return undefined
    }
    const objectUrl = URL.createObjectURL(replacementImage)
    setReplacementPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [replacementImage])

  useEffect(() => {
    setInput('')
    setSelectedImage(null)
    setIsMediaOpen(false)
    setEditingMessageId(null)
    setEditingText('')
    setReplacementImage(null)
    if (!selectedUser) {
      setMessages([])
      return undefined
    }

    const controller = new AbortController()
    setMessages([])
    getMessages(selectedUser._id, controller.signal)
    return () => controller.abort()
  }, [selectedUser, getMessages, setMessages])

  useEffect(() => {
    if (scrollEnd.current && messages) {
      scrollEnd.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  return selectedUser ? (
    <section className='relative h-full overflow-hidden bg-white'>
      <div className='relative z-20 flex h-[76px] items-center gap-3 border-b border-slate-100 bg-white px-4 sm:px-7'>
        <button type='button' onClick={() => setIsMediaOpen((open) => !open)} aria-expanded={isMediaOpen} aria-label={`View shared media with ${selectedUser.fullName}`} className='flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left hover:bg-slate-50'>
          <img src={selectedUser.profilePic || assets.avatar_icon} alt='' className='h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-violet-100' />
          <span className='min-w-0'>
            <span className='block truncate text-[15px] font-bold text-slate-800'>{selectedUser.fullName}</span>
            <span className='flex items-center gap-1.5 text-xs text-slate-500'>
              <span className={`h-2 w-2 rounded-full ${onlineUsers.includes(selectedUser._id) ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              {onlineUsers.includes(selectedUser._id) ? 'Active now' : 'Offline'}
            </span>
          </span>
        </button>
        <button type='button' onClick={() => setIsMediaOpen((open) => !open)} aria-label={isMediaOpen ? 'Close shared media' : 'Open shared media'} aria-expanded={isMediaOpen} className={`flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${isMediaOpen ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-slate-200 bg-white text-slate-500 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700'}`}>
          <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'><rect x='3.5' y='4.5' width='17' height='15' rx='2.5' /><circle cx='8.5' cy='9' r='1.5' /><path strokeLinecap='round' strokeLinejoin='round' d='m5 17 5-5 3.5 3.5 2.5-2.5 3 3' /></svg>
          <span className='hidden sm:inline'>Media</span>
          <span className='min-w-5 rounded-full bg-slate-100 px-1.5 py-0.5 text-center text-[11px] leading-4 text-slate-500'>{sharedImages.length}</span>
        </button>
        <button type='button' onClick={() => setSelectedUser(null)} aria-label='Back to conversations' className='md:hidden'>
          <img src={assets.arrow_icon} alt='' className='max-w-7 opacity-60' />
        </button>
      </div>

      {isMediaOpen && <div className='absolute right-0 top-[76px] z-30 flex max-h-[calc(100%-152px)] w-full flex-col border-b border-l border-slate-200 bg-white shadow-2xl sm:w-[min(380px,90%)]'>
        <div className='flex items-center justify-between border-b border-slate-100 px-5 py-4'>
          <div><h2 className='font-bold text-slate-800'>Shared media</h2><p className='mt-0.5 text-xs text-slate-400'>{sharedImages.length} {sharedImages.length === 1 ? 'item' : 'items'}</p></div>
          <button type='button' onClick={() => setIsMediaOpen(false)} aria-label='Close shared media' className='grid h-9 w-9 place-items-center rounded-full text-xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700'>×</button>
        </div>
        <div className='grid flex-1 auto-rows-max grid-cols-2 content-start gap-2 overflow-y-auto p-4 sm:grid-cols-3'>
          {sharedImages.map((message) => <button type='button' key={message._id} onClick={() => window.open(message.image, '_blank', 'noopener,noreferrer')} aria-label={`Open shared image from ${formatMessageTime(message.createdAt)}`} className='aspect-square overflow-hidden rounded-xl bg-slate-100 focus-visible:outline-violet-500'><img src={message.image} alt='Shared in this conversation' className='h-full w-full object-cover transition-transform hover:scale-105' /></button>)}
          {sharedImages.length === 0 && <p className='col-span-full px-3 py-10 text-center text-sm leading-6 text-slate-400'>Photos shared in this conversation will appear here.</p>}
        </div>
      </div>}

      <div className='flex h-[calc(100%-152px)] flex-col overflow-y-auto bg-slate-50/70 px-4 py-5 sm:px-7'>
        {messages.map((msg) => {
          const isOwnMessage = msg.senderId === authUser._id
          const isEditing = editingMessageId === msg._id

          return (
            <div key={msg._id} className={`flex w-full ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex max-w-[85%] flex-col ${isOwnMessage ? 'items-end' : 'items-start'}`}>
                {isEditing ? (
                  <div className='mb-2 flex w-[min(75vw,360px)] flex-col gap-2 rounded-2xl border border-violet-200 bg-white p-3 shadow-lg shadow-slate-900/5'>
                    {msg.image && (
                      <div className='flex items-center gap-3'>
                        <img src={replacementPreviewUrl || msg.image} alt='Image being edited' className='h-16 w-16 rounded object-cover' />
                        <div className='min-w-0 flex-1'>
                          <p className='truncate text-xs text-slate-500'>{replacementImage?.name || 'Current image'}</p>
                          <button type='button' onClick={() => editImageInput.current?.click()} className='text-xs text-violet-700 underline'>Choose replacement</button>
                        </div>
                        <input ref={editImageInput} onChange={handleSelectReplacementImage} type='file' accept='image/png, image/jpeg' hidden />
                      </div>
                    )}
                    {msg.text !== undefined && (
                      <textarea value={editingText} onChange={(event) => setEditingText(event.target.value)} maxLength={2000} rows={3} aria-label='Edit message text' className='w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-violet-300' />
                    )}
                    <div className='flex justify-end gap-3 text-xs'>
                      <button type='button' onClick={cancelEditing} className='text-slate-500 hover:text-slate-800'>Cancel</button>
                      <button type='button' onClick={() => saveMessageEdit(msg)} disabled={isSavingEdit || (msg.image && !replacementImage && msg.text === undefined)} className='text-violet-700 hover:text-violet-900 disabled:opacity-50'>
                        {isSavingEdit ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {msg.image && <img src={msg.image} alt='Shared image' className='mb-2 max-w-[230px] rounded-2xl border border-slate-200 shadow-sm' />}
                    {msg.text && (
                      <p className={`mb-2 max-w-[min(75vw,420px)] break-words rounded-2xl px-4 py-3 text-[14px] leading-relaxed shadow-sm ${isOwnMessage ? 'rounded-br-md bg-violet-600 text-white' : 'rounded-bl-md border border-slate-100 bg-white text-slate-700'}`}>
                        {msg.text}
                      </p>
                    )}
                  </>
                )}
                {msg.editedAt && <p className='mb-1 text-[11px] text-slate-400'>Edited</p>}
                <div className='mb-2 flex items-center gap-1 text-[11px] text-slate-400'>
                  <span>{formatMessageTime(msg.createdAt)}</span>
                  {isOwnMessage && (
                    <svg
                      viewBox='0 0 18 12'
                      role='img'
                      aria-label={msg.seen ? 'Seen' : msg.delivered ? 'Delivered' : 'Sent'}
                      title={msg.seen ? 'Seen' : msg.delivered ? 'Delivered' : 'Sent'}
                      className={`h-3 w-[18px] ${msg.seen ? 'text-sky-500' : 'text-slate-400'}`}
                      fill='none'
                      stroke='currentColor'
                      strokeWidth='1.8'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                    >
                      <path d='m2 6 3.2 3.2L12 2.5' />
                      {(msg.delivered || msg.seen) && <path d='m6 6 3.2 3.2L16 2.5' />}
                    </svg>
                  )}
                </div>
                {!isEditing && (
                  <div className={`mb-3 flex gap-3 text-xs ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                    {isOwnMessage && <button type='button' onClick={() => startEditing(msg)} className='text-violet-600 hover:text-violet-800'>Edit</button>}
                    <button type='button' onClick={() => handleDeleteMessage(msg)} className='text-rose-500 hover:text-rose-700'>
                      {isOwnMessage ? 'Delete for everyone' : 'Delete for me'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
        <div ref={scrollEnd} />
      </div>

      {selectedImage && imagePreviewUrl && (
        <div className='absolute bottom-[76px] left-4 right-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 sm:left-7 sm:right-7'>
          <img src={imagePreviewUrl} alt='Selected image preview' className='h-12 w-12 shrink-0 rounded-lg object-cover' />
          <div className='min-w-0 flex-1'>
            <p className='truncate text-sm text-slate-800'>{selectedImage.name}</p>
            <p className='text-xs text-slate-400'>Ready to send</p>
          </div>
          <button type='button' onClick={() => setSelectedImage(null)} aria-label='Remove selected image' className='rounded-full px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800'>
            Remove
          </button>
        </div>
      )}

      <form onSubmit={handleSendMessage} className='absolute bottom-0 left-0 right-0 flex h-[76px] items-center gap-3 border-t border-slate-100 bg-white px-4 sm:px-7'>
        <div className='flex flex-1 items-center rounded-2xl border border-slate-200 bg-slate-50 px-3 focus-within:border-violet-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-violet-100'>
          <input
            onChange={(event) => setInput(event.target.value)}
            value={input}
            onKeyDown={(event) => event.key === 'Enter' && handleSendMessage(event)}
            type='text'
            placeholder='Send a message'
            className='flex-1 border-none bg-transparent p-3 text-sm text-slate-800 outline-none placeholder:text-slate-400'
            disabled={isSending}
          />
          <input ref={imageInput} onChange={handleSelectImage} type='file' id='image' accept='image/png, image/jpeg' hidden disabled={isSending} />
          <label htmlFor='image' aria-label='Attach image' className={isSending ? 'mr-2 opacity-50' : 'mr-2 cursor-pointer rounded-lg p-1 hover:bg-violet-100'}>
            <img src={assets.gallery_icon} alt='Choose image' className='w-5' />
          </label>
        </div>
        <button type='submit' aria-label='Send message' disabled={isSending || (!input.trim() && !selectedImage)} className='grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-2xl bg-violet-600 shadow-md shadow-violet-600/20 hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50'>
          <img src={assets.send_button} alt='' className='w-5 brightness-0 invert' />
        </button>
      </form>
    </section>
  ) : (
    <section className='relative flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,#f1edff_0%,#ffffff_58%)] px-8 text-center max-md:hidden'>
      <span className='mb-6 grid h-20 w-20 place-items-center rounded-[28px] border border-violet-100 bg-white shadow-lg shadow-violet-900/5'><img src={assets.logo_icon} alt='' className='h-12 w-12' /></span>
      <p className='text-2xl font-bold tracking-tight text-slate-800'>Your conversations, in one place</p>
      <p className='mt-2 max-w-sm text-sm leading-6 text-slate-500'>Choose someone from your messages to start chatting. Your next great conversation is just a hello away.</p>
    </section>
  )
}

export default ChatContainer
