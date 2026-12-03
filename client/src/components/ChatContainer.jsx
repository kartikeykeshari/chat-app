import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import assets from '../assets/assets'
import { formatMessageTime } from '../lib/utils'
import { AuthContext } from '../../context/AuthContext'
import { ChatContext } from '../../context/ChatContext'
import toast from 'react-hot-toast'

const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('Could not read this image'))
  reader.readAsDataURL(file)
})

const ChatContainer = () => {
  const { messages, selectedUser, setSelectedUser, sendMessage, getMessages, setMessages, editMessage, deleteMessage, updateLiveLocation, stopLiveLocation } = useContext(ChatContext)
  const { authUser, onlineUsers } = useContext(AuthContext)
  const scrollEnd = useRef(null)
  const messageList = useRef(null)
  const shouldAutoScroll = useRef(true)
  const attachmentInput = useRef(null)
  const editImageInput = useRef(null)
  const liveLocationWatch = useRef(null)
  const liveLocationMessageId = useRef(null)
  const lastLocationUpdate = useRef(0)

  const [input, setInput] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [filePreviewUrl, setFilePreviewUrl] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [isAttachmentMenuOpen, setIsAttachmentMenuOpen] = useState(false)
  const [editingMessageId, setEditingMessageId] = useState(null)
  const [editingText, setEditingText] = useState('')
  const [replacementImage, setReplacementImage] = useState(null)
  const [replacementPreviewUrl, setReplacementPreviewUrl] = useState('')
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [isMediaOpen, setIsMediaOpen] = useState(false)
  const sharedMedia = useMemo(() => messages.filter((message) => message.image || message.media?.url), [messages])

  const handleSendMessage = async (event) => {
    event?.preventDefault()
    const messageText = input.trim()
    if ((!messageText && !selectedFile) || isSending) return

    setIsSending(true)
    try {
      const messageData = {}
      if (messageText) messageData.text = messageText
      if (selectedFile) {
        const type = selectedFile.type.startsWith('image/') ? 'image' : selectedFile.type.startsWith('video/') ? 'video' : 'document'
        messageData.media = {
          type,
          fileName: selectedFile.name,
          mimeType: selectedFile.type,
          dataUrl: await readFileAsDataUrl(selectedFile),
        }
      }

      if (await sendMessage(messageData)) {
        setInput('')
        setSelectedFile(null)
        if (attachmentInput.current) attachmentInput.current.value = ''
      }
    } catch (error) {
      toast.error(error.message || 'Could not send this attachment')
    } finally {
      setIsSending(false)
    }
  }

  const handleSelectAttachment = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const type = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'document'
    const allowedImage = /^image\/(jpeg|png|webp|gif)$/.test(file.type)
    const allowedVideo = /^video\/(mp4|webm|quicktime)$/.test(file.type)
    const allowedDocument = /^(application\/pdf|application\/msword|application\/vnd\.(openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|ms-excel|ms-powerpoint)|text\/(plain|csv))$/.test(file.type)
    const allowed = type === 'image' ? allowedImage : type === 'video' ? allowedVideo : allowedDocument
    if (!allowed) {
      toast.error('Choose an image, video, PDF, Office document, or text file')
      return
    }
    const maxBytes = type === 'image' ? 8 : type === 'video' ? 15 : 10
    if (file.size > maxBytes * 1024 * 1024) {
      toast.error(`This ${type} must be smaller than ${maxBytes} MB`)
      return
    }

    setSelectedFile(file)
    setIsAttachmentMenuOpen(false)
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
        changes.image = await readFileAsDataUrl(replacementImage)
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

  const getCurrentCoordinates = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location sharing is not available in this browser'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) => reject(new Error(error.code === error.PERMISSION_DENIED ? 'Allow location access to share your location' : 'Could not get your location. Try again')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
    )
  })

  const handleShareLocation = async (kind) => {
    if (isSending) return
    setIsSending(true)
    setIsAttachmentMenuOpen(false)
    try {
      const coordinates = await getCurrentCoordinates()
      const message = await sendMessage({ location: { ...coordinates, kind } })
      if (message && kind === 'live') {
        if (liveLocationWatch.current !== null) navigator.geolocation.clearWatch(liveLocationWatch.current)
        lastLocationUpdate.current = 0
        liveLocationMessageId.current = message._id
        liveLocationWatch.current = navigator.geolocation.watchPosition(({ coords }) => {
          if (Date.now() - lastLocationUpdate.current < 5000) return
          if (new Date(message.location.liveUntil).getTime() <= Date.now()) {
            navigator.geolocation.clearWatch(liveLocationWatch.current)
            liveLocationWatch.current = null
            return
          }
          lastLocationUpdate.current = Date.now()
          updateLiveLocation(message._id, { latitude: coords.latitude, longitude: coords.longitude })
        }, () => toast.error('Live location updates stopped. Check your location permission.'), {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        })
      }
    } catch (error) {
      toast.error(error.message || 'Could not share your location')
    } finally {
      setIsSending(false)
    }
  }

  const handleStopLiveLocation = async (messageId) => {
    if (await stopLiveLocation(messageId) && liveLocationMessageId.current === messageId) {
      if (liveLocationWatch.current !== null) navigator.geolocation.clearWatch(liveLocationWatch.current)
      liveLocationWatch.current = null
      liveLocationMessageId.current = null
    }
  }

  useEffect(() => {
    if (!selectedFile) {
      setFilePreviewUrl('')
      return undefined
    }

    const objectUrl = URL.createObjectURL(selectedFile)
    setFilePreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [selectedFile])

  useEffect(() => {
    if (!replacementImage) {
      setReplacementPreviewUrl('')
      return undefined
    }
    const objectUrl = URL.createObjectURL(replacementImage)
    setReplacementPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [replacementImage])

  useEffect(() => () => {
    if (liveLocationWatch.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(liveLocationWatch.current)
    }
  }, [])

  useEffect(() => {
    setInput('')
    setSelectedFile(null)
    setIsAttachmentMenuOpen(false)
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
    if (scrollEnd.current && shouldAutoScroll.current) {
      scrollEnd.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length])

  const handleMessageListScroll = () => {
    const list = messageList.current
    if (!list) return
    shouldAutoScroll.current = list.scrollHeight - list.scrollTop - list.clientHeight < 140
  }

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
          <span className='min-w-5 rounded-full bg-slate-100 px-1.5 py-0.5 text-center text-[11px] leading-4 text-slate-500'>{sharedMedia.length}</span>
        </button>
        <button type='button' onClick={() => setSelectedUser(null)} aria-label='Back to conversations' className='md:hidden'>
          <img src={assets.arrow_icon} alt='' className='max-w-7 opacity-60' />
        </button>
      </div>

      {isMediaOpen && <div className='absolute right-0 top-[76px] z-30 flex max-h-[calc(100%-152px)] w-full flex-col border-b border-l border-slate-200 bg-white shadow-2xl sm:w-[min(380px,90%)]'>
        <div className='flex items-center justify-between border-b border-slate-100 px-5 py-4'>
          <div><h2 className='font-bold text-slate-800'>Shared media</h2><p className='mt-0.5 text-xs text-slate-400'>{sharedMedia.length} {sharedMedia.length === 1 ? 'item' : 'items'}</p></div>
          <button type='button' onClick={() => setIsMediaOpen(false)} aria-label='Close shared media' className='grid h-9 w-9 place-items-center rounded-full text-xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700'>×</button>
        </div>
        <div className='grid flex-1 auto-rows-max grid-cols-2 content-start gap-2 overflow-y-auto p-4 sm:grid-cols-3'>
          {sharedMedia.map((message) => {
            const media = message.media || { type: 'image', url: message.image, fileName: 'Photo' }
            return media.type === 'image' ? (
              <button type='button' key={message._id} onClick={() => window.open(media.url, '_blank', 'noopener,noreferrer')} aria-label={`Open shared photo from ${formatMessageTime(message.createdAt)}`} className='aspect-square overflow-hidden rounded-xl bg-slate-100 focus-visible:outline-violet-500'><img src={media.url} alt='Shared in this conversation' className='h-full w-full object-cover transition-transform hover:scale-105' /></button>
            ) : media.type === 'video' ? (
              <video key={message._id} src={media.url} controls preload='metadata' aria-label={media.fileName || 'Shared video'} className='aspect-square w-full rounded-xl bg-slate-900 object-contain' />
            ) : (
              <a key={message._id} href={media.url} target='_blank' rel='noreferrer' className='flex min-h-24 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700 hover:border-violet-200 hover:bg-violet-50'>
                <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.7' className='h-6 w-6 text-violet-600'><path strokeLinecap='round' strokeLinejoin='round' d='M7 3.75h6l4 4v12.5H7a2 2 0 01-2-2v-12.5a2 2 0 012-2z' /><path strokeLinecap='round' strokeLinejoin='round' d='M13 4v4h4M8 13h8M8 16h8' /></svg>
                <span className='mt-3 line-clamp-2 break-all text-xs font-semibold'>{media.fileName || 'Document'}</span>
              </a>
            )
          })}
          {sharedMedia.length === 0 && <p className='col-span-full px-3 py-10 text-center text-sm leading-6 text-slate-400'>Photos, videos, and documents shared here will appear in this space.</p>}
        </div>
      </div>}

      <div ref={messageList} onScroll={handleMessageListScroll} className='flex h-[calc(100%-152px)] flex-col overflow-y-auto bg-slate-50/70 px-4 py-5 sm:px-7'>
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
                    {(msg.media?.type === 'image' || msg.image) && <img src={msg.media?.url || msg.image} alt='Shared image' className='mb-2 max-h-[360px] max-w-[min(75vw,420px)] rounded-2xl border border-slate-200 object-contain shadow-sm' />}
                    {msg.media?.type === 'video' && <video src={msg.media.url} controls preload='metadata' className='mb-2 max-h-[360px] max-w-[min(75vw,420px)] rounded-2xl bg-black shadow-sm' />}
                    {msg.media?.type === 'document' && <a href={msg.media.url} target='_blank' rel='noreferrer' download={msg.media.fileName} className='mb-2 flex w-[min(75vw,360px)] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-slate-700 shadow-sm hover:border-violet-200 hover:bg-violet-50'>
                      <span className='grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700'><svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.7' className='h-6 w-6'><path strokeLinecap='round' strokeLinejoin='round' d='M7 3.75h6l4 4v12.5H7a2 2 0 01-2-2v-12.5a2 2 0 012-2z' /><path strokeLinecap='round' strokeLinejoin='round' d='M13 4v4h4M8 13h8M8 16h8' /></svg></span>
                      <span className='min-w-0'><span className='block truncate text-sm font-semibold'>{msg.media.fileName}</span><span className='block text-xs uppercase text-slate-400'>{(msg.media.mimeType || 'file').split('/').pop()} · {Math.max(1, Math.round((msg.media.size || 0) / 1024))} KB</span></span>
                      <span className='ml-auto text-xs font-semibold text-violet-700'>Open</span>
                    </a>}
                    {msg.location && <div className='mb-2 w-[min(75vw,340px)] rounded-2xl border border-violet-100 bg-white p-4 shadow-sm'>
                      <div className='flex items-center gap-3'>
                        <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-100 text-violet-700'><svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'><path strokeLinecap='round' strokeLinejoin='round' d='M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1114 0z' /><circle cx='12' cy='10' r='2.2' /></svg></span>
                        <span><span className='block text-sm font-bold text-slate-800'>{msg.location.kind === 'live' ? 'Live location' : 'Current location'}</span><span className='text-xs text-slate-500'>{msg.location.kind === 'live' && msg.location.active && new Date(msg.location.liveUntil).getTime() > Date.now() ? 'Updating for up to 15 minutes' : `${msg.location.latitude.toFixed(5)}, ${msg.location.longitude.toFixed(5)}`}</span></span>
                      </div>
                      <a href={`https://www.google.com/maps?q=${msg.location.latitude},${msg.location.longitude}`} target='_blank' rel='noreferrer' className='mt-3 inline-flex rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-700'>Open map</a>
                      {msg.location.kind === 'live' && msg.senderId === authUser?._id && msg.location.active && new Date(msg.location.liveUntil).getTime() > Date.now() && <button type='button' onClick={() => handleStopLiveLocation(msg._id)} className='ml-2 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50'>Stop sharing</button>}
                      {msg.location.kind === 'live' && (!msg.location.active || new Date(msg.location.liveUntil).getTime() <= Date.now()) && <p className='mt-2 text-xs text-slate-400'>Live sharing has ended</p>}
                    </div>}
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

      {selectedFile && filePreviewUrl && (
        <div className='absolute bottom-[76px] left-4 right-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 sm:left-7 sm:right-7'>
          {selectedFile.type.startsWith('image/') ? <img src={filePreviewUrl} alt='Selected attachment preview' className='h-12 w-12 shrink-0 rounded-lg object-cover' /> : selectedFile.type.startsWith('video/') ? <video src={filePreviewUrl} aria-label='Video preview' className='h-12 w-12 shrink-0 rounded-lg bg-black object-cover' /> : <span className='grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-700'><svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.7' className='h-6 w-6'><path strokeLinecap='round' strokeLinejoin='round' d='M7 3.75h6l4 4v12.5H7a2 2 0 01-2-2v-12.5a2 2 0 012-2z' /><path strokeLinecap='round' strokeLinejoin='round' d='M13 4v4h4' /></svg></span>}
          <div className='min-w-0 flex-1'>
            <p className='truncate text-sm text-slate-800'>{selectedFile.name}</p>
            <p className='text-xs text-slate-400'>Ready to send</p>
          </div>
          <button type='button' onClick={() => { setSelectedFile(null); if (attachmentInput.current) attachmentInput.current.value = '' }} aria-label='Remove attachment' className='rounded-full px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800'>
            Remove
          </button>
        </div>
      )}

      <form onSubmit={handleSendMessage} className='absolute bottom-0 left-0 right-0 flex h-[76px] items-center gap-3 border-t border-slate-100 bg-white px-4 sm:px-7'>
        <input ref={attachmentInput} onChange={handleSelectAttachment} type='file' id='chat-attachment' accept='image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv' hidden disabled={isSending} />
        <div className='relative'>
          <button type='button' onClick={() => setIsAttachmentMenuOpen((open) => !open)} aria-label='Add an attachment or location' aria-expanded={isAttachmentMenuOpen} disabled={isSending} className='grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50'>
            <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-6 w-6'><path strokeLinecap='round' strokeLinejoin='round' d='M12 5v14M5 12h14' /></svg>
          </button>
          {isAttachmentMenuOpen && <div className='absolute bottom-14 left-0 z-40 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl'>
            <label htmlFor='chat-attachment' className='flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-700'><span className='grid h-9 w-9 place-items-center rounded-xl bg-violet-100 text-violet-700'><svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'><rect x='3.5' y='4' width='17' height='16' rx='2.5' /><circle cx='8.5' cy='9' r='1.5' /><path strokeLinecap='round' strokeLinejoin='round' d='m5 17 5-5 3 3 2-2 4 4' /></svg></span>Photos, videos & documents</label>
            <button type='button' onClick={() => handleShareLocation('current')} className='flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-700'><span className='grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700'><svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'><path strokeLinecap='round' strokeLinejoin='round' d='M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1114 0z' /><circle cx='12' cy='10' r='2.2' /></svg></span>Share current location</button>
            <button type='button' onClick={() => handleShareLocation('live')} className='flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-violet-50 hover:text-violet-700'><span className='grid h-9 w-9 place-items-center rounded-xl bg-sky-100 text-sky-700'><svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' className='h-5 w-5'><circle cx='12' cy='12' r='8' /><circle cx='12' cy='12' r='3' /><path strokeLinecap='round' d='M12 2v2m10 8h-2M4 12H2m10 10v-2' /></svg></span><span>Share live location<small className='mt-0.5 block font-normal text-slate-400'>For up to 15 minutes</small></span></button>
          </div>}
        </div>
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
        </div>
        <button type='submit' aria-label='Send message' disabled={isSending || (!input.trim() && !selectedFile)} className='grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-2xl bg-violet-600 text-white shadow-md shadow-violet-600/20 hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50'>
          {isSending ? <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' className='h-5 w-5 animate-spin'><circle cx='12' cy='12' r='9' stroke='currentColor' strokeWidth='3' opacity='.25' /><path d='M21 12a9 9 0 00-9-9' stroke='currentColor' strokeWidth='3' strokeLinecap='round' /></svg> : <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.9' strokeLinecap='round' strokeLinejoin='round' className='h-5 w-5'><path d='m22 2-7 20-4-9-9-4 20-7Z' /><path d='M22 2 11 13' /></svg>}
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
