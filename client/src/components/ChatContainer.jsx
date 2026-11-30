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
    <div className='h-full overflow-scroll relative backdrop-blur-lg'>
      <div className='flex items-center gap-3 py-3 mx-4 border-b border-stone-500'>
        <img src={selectedUser.profilePic || assets.avatar_icon} alt='' className='w-8 rounded-full' />
        <p className='flex-1 text-lg text-white flex items-center gap-2'>
          {selectedUser.fullName}
          {onlineUsers.includes(selectedUser._id) && (
            <span className='w-2 h-2 rounded-full bg-green-500' />
          )}
        </p>
        <button type='button' onClick={() => setSelectedUser(null)} aria-label='Back to conversations' className='md:hidden'>
          <img src={assets.arrow_icon} alt='' className='max-w-7' />
        </button>
        <img src={assets.help_icon} alt='' className='max-md:hidden max-w-5' />
      </div>

      <div className='flex flex-col h-[calc(100%-120px)] overflow-y-scroll p-3 pb-32'>
        {messages.map((msg) => {
          const isOwnMessage = msg.senderId === authUser._id
          const isEditing = editingMessageId === msg._id

          return (
            <div key={msg._id} className={`flex w-full ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex max-w-[85%] flex-col ${isOwnMessage ? 'items-end' : 'items-start'}`}>
                {isEditing ? (
                  <div className='mb-2 flex w-[min(75vw,360px)] flex-col gap-2 rounded-lg border border-violet-400/50 bg-[#211d38] p-3'>
                    {msg.image && (
                      <div className='flex items-center gap-3'>
                        <img src={replacementPreviewUrl || msg.image} alt='Image being edited' className='h-16 w-16 rounded object-cover' />
                        <div className='min-w-0 flex-1'>
                          <p className='truncate text-xs text-gray-300'>{replacementImage?.name || 'Current image'}</p>
                          <button type='button' onClick={() => editImageInput.current?.click()} className='text-xs text-violet-300 underline'>Choose replacement</button>
                        </div>
                        <input ref={editImageInput} onChange={handleSelectReplacementImage} type='file' accept='image/png, image/jpeg' hidden />
                      </div>
                    )}
                    {msg.text !== undefined && (
                      <textarea value={editingText} onChange={(event) => setEditingText(event.target.value)} maxLength={2000} rows={3} aria-label='Edit message text' className='w-full resize-y rounded bg-black/20 p-2 text-sm text-white outline-none focus:ring-2 focus:ring-violet-500' />
                    )}
                    <div className='flex justify-end gap-3 text-xs'>
                      <button type='button' onClick={cancelEditing} className='text-gray-300 hover:text-white'>Cancel</button>
                      <button type='button' onClick={() => saveMessageEdit(msg)} disabled={isSavingEdit || (msg.image && !replacementImage && msg.text === undefined)} className='text-violet-300 hover:text-violet-200 disabled:opacity-50'>
                        {isSavingEdit ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {msg.image && <img src={msg.image} alt='Shared image' className='mb-2 max-w-[230px] rounded-lg border border-gray-700' />}
                    {msg.text && (
                      <p className={`mb-2 max-w-[280px] break-words rounded-lg bg-violet-500/30 p-2 text-sm font-light text-white ${isOwnMessage ? 'rounded-br-none' : 'rounded-bl-none'}`}>
                        {msg.text}
                      </p>
                    )}
                  </>
                )}
                {msg.editedAt && <p className='mb-1 text-[10px] text-gray-400'>Edited</p>}
                <div className='mb-2 flex items-center gap-1 text-[10px] text-gray-400'>
                  <span>{formatMessageTime(msg.createdAt)}</span>
                  {isOwnMessage && (
                    <svg
                      viewBox='0 0 18 12'
                      role='img'
                      aria-label={msg.seen ? 'Seen' : msg.delivered ? 'Delivered' : 'Sent'}
                      title={msg.seen ? 'Seen' : msg.delivered ? 'Delivered' : 'Sent'}
                      className={`h-3 w-[18px] ${msg.seen ? 'text-sky-400' : 'text-gray-400'}`}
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
                    {isOwnMessage && <button type='button' onClick={() => startEditing(msg)} className='text-violet-300 hover:text-violet-100'>Edit</button>}
                    <button type='button' onClick={() => handleDeleteMessage(msg)} className='text-red-300 hover:text-red-200'>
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
        <div className='absolute bottom-16 left-3 right-3 flex items-center gap-3 rounded-xl border border-gray-600 bg-[#211d38]/95 p-2 shadow-lg'>
          <img src={imagePreviewUrl} alt='Selected image preview' className='h-12 w-12 shrink-0 rounded-lg object-cover' />
          <div className='min-w-0 flex-1'>
            <p className='truncate text-sm text-white'>{selectedImage.name}</p>
            <p className='text-xs text-gray-400'>Ready to send</p>
          </div>
          <button type='button' onClick={() => setSelectedImage(null)} aria-label='Remove selected image' className='rounded-full px-2 py-1 text-xl leading-none text-gray-300 hover:bg-white/10 hover:text-white'>
            Remove
          </button>
        </div>
      )}

      <div className='absolute bottom-0 left-0 right-0 flex items-center gap-3 p-3'>
        <div className='flex-1 flex items-center bg-gray-100/12 px-3 rounded-full'>
          <input
            onChange={(event) => setInput(event.target.value)}
            value={input}
            onKeyDown={(event) => event.key === 'Enter' && handleSendMessage(event)}
            type='text'
            placeholder='Send a message'
            className='flex-1 text-sm p-3 border-none rounded-lg outline-none text-white placeholder-gray-400'
            disabled={isSending}
          />
          <input ref={imageInput} onChange={handleSelectImage} type='file' id='image' accept='image/png, image/jpeg' hidden disabled={isSending} />
          <label htmlFor='image' className={isSending ? 'mr-2 opacity-50' : 'mr-2 cursor-pointer'}>
            <img src={assets.gallery_icon} alt='Choose image' className='w-5' />
          </label>
        </div>
        <button type='button' onClick={handleSendMessage} aria-label='Send message' disabled={isSending || (!input.trim() && !selectedImage)} className='cursor-pointer disabled:cursor-not-allowed disabled:opacity-50'>
          <img src={assets.send_button} alt='' className='w-7' />
        </button>
      </div>
    </div>
  ) : (
    <div className='flex flex-col items-center justify-center gap-2 text-gray-500 bg-white/10 max-md:hidden'>
      <img src={assets.logo_icon} alt='' className='max-w-16' />
      <p className='text-lg font-medium text-white'>Chat anytime, anywhere</p>
    </div>
  )
}

export default ChatContainer
