import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./AuthContext";
import toast from "react-hot-toast";

export const ChatContext = createContext();

export const ChatProvider = ({ children }) => {
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [unseenMessages, setUnseenMessages] = useState({});
  const { socket, axios, authUser } = useContext(AuthContext);

  const getUsers = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/messages/users");
      if (data.success) {
        setUsers(data.users);
        setUnseenMessages(data.unseenMessages);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  }, [axios]);

  const getMessages = useCallback(async (userId, signal) => {
    try {
      const { data } = await axios.get(`/api/messages/${userId}`, { signal });
      if (data.success) setMessages(data.messages);
    } catch (error) {
      if (error.code !== "ERR_CANCELED") {
        toast.error(error.response?.data?.message || error.message);
      }
    }
  }, [axios]);

  const sendMessage = useCallback(async (messageData) => {
    if (!selectedUser) return false;

    try {
      const { data } = await axios.post(`/api/messages/send/${selectedUser._id}`, messageData);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }

      setMessages((previousMessages) => [...previousMessages, data.newMessage]);
      return data.newMessage;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return false;
    }
  }, [axios, selectedUser]);

  const updateLiveLocation = useCallback(async (messageId, location) => {
    try {
      const { data } = await axios.put(`/api/messages/live-location/${messageId}`, location);
      if (!data.success) return false;
      setMessages((previousMessages) => previousMessages.map((message) =>
        message._id === messageId ? data.message : message
      ));
      return true;
    } catch (error) {
      return false;
    }
  }, [axios]);

  const stopLiveLocation = useCallback(async (messageId) => {
    try {
      const { data } = await axios.put(`/api/messages/live-location/${messageId}/stop`);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }
      setMessages((previousMessages) => previousMessages.map((message) =>
        message._id === messageId ? data.message : message
      ));
      toast.success("Live location sharing stopped");
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return false;
    }
  }, [axios]);

  const editMessage = useCallback(async (messageId, changes) => {
    try {
      const { data } = await axios.put(`/api/messages/edit/${messageId}`, changes);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }
      setMessages((previousMessages) => previousMessages.map((message) =>
        message._id === messageId ? data.message : message
      ));
      toast.success("Message updated");
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return false;
    }
  }, [axios]);

  const deleteMessage = useCallback(async (messageId) => {
    try {
      const { data } = await axios.delete(`/api/messages/${messageId}`);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }
      setMessages((previousMessages) => previousMessages.filter((message) => message._id !== messageId));
      toast.success(data.scope === "me" ? "Message deleted for you" : "Message deleted for everyone");
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return false;
    }
  }, [axios]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewMessage = (newMessage) => {
      if (newMessage.senderId === authUser?._id) return;

      axios.put(`/api/messages/delivered/${newMessage._id}`).catch(() => {});

      if (selectedUser && newMessage.senderId === selectedUser._id) {
        setMessages((previousMessages) =>
          previousMessages.some((message) => message._id === newMessage._id)
            ? previousMessages
            : [...previousMessages, newMessage]
        );
        setUnseenMessages((previous) => ({ ...previous, [newMessage.senderId]: 0 }));
        axios.put(`/api/messages/mark/${newMessage._id}`).catch(() => {});
        return;
      }

      setUnseenMessages((previous) => ({
        ...previous,
        [newMessage.senderId]: (previous[newMessage.senderId] || 0) + 1,
      }));
    };

    const handleMessageUpdated = (updatedMessage) => {
      setMessages((previousMessages) => previousMessages.map((message) =>
        message._id === updatedMessage._id ? updatedMessage : message
      ));
    };

    const handleMessageStatusUpdated = ({ _id, delivered, seen }) => {
      setMessages((previousMessages) => previousMessages.map((message) =>
        message._id === _id ? { ...message, delivered, seen } : message
      ));
    };

    const handleMessageDeleted = ({ _id, senderId, seen }) => {
      setMessages((previousMessages) => previousMessages.filter((message) => message._id !== _id));
      if (senderId && senderId !== authUser?._id && !seen) {
        setUnseenMessages((previous) => ({
          ...previous,
          [senderId]: Math.max(0, (previous[senderId] || 0) - 1),
        }));
      }
    };

    const handleMessageHidden = ({ _id, userId, senderId, seen }) => {
      if (userId !== authUser?._id) return;
      setMessages((previousMessages) => previousMessages.filter((message) => message._id !== _id));
      if (senderId && senderId !== authUser?._id && !seen) {
        setUnseenMessages((previous) => ({
          ...previous,
          [senderId]: Math.max(0, (previous[senderId] || 0) - 1),
        }));
      }
    };

    socket.on("newMessage", handleNewMessage);
    socket.on("messageUpdated", handleMessageUpdated);
    socket.on("messageStatusUpdated", handleMessageStatusUpdated);
    socket.on("messageDeleted", handleMessageDeleted);
    socket.on("messageHidden", handleMessageHidden);
    return () => {
      socket.off("newMessage", handleNewMessage);
      socket.off("messageUpdated", handleMessageUpdated);
      socket.off("messageStatusUpdated", handleMessageStatusUpdated);
      socket.off("messageDeleted", handleMessageDeleted);
      socket.off("messageHidden", handleMessageHidden);
    };
  }, [socket, selectedUser, authUser?._id, axios]);

  const value = useMemo(() => ({
    messages,
    users,
    selectedUser,
    setMessages,
    getUsers,
    getMessages,
    sendMessage,
    updateLiveLocation,
    stopLiveLocation,
    editMessage,
    deleteMessage,
    setSelectedUser,
    unseenMessages,
    setUnseenMessages,
  }), [messages, users, selectedUser, getUsers, getMessages, sendMessage, updateLiveLocation, stopLiveLocation, editMessage, deleteMessage, unseenMessages]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};
