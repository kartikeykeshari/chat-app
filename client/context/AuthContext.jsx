import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { io } from "socket.io-client";

const backendUrl = import.meta.env.VITE_BACKEND_URL;
axios.defaults.baseURL = backendUrl;

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [isAuthLoading, setIsAuthLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [authUser, setAuthUser] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [socket, setSocket] = useState(null);
  const socketRef = useRef(null);

  const connectSocket = useCallback((userData, authToken) => {
    if (!userData || !authToken || socketRef.current?.connected) return;

    socketRef.current?.disconnect();
    const newSocket = io(backendUrl, {
      auth: { token: authToken },
      transports: ["websocket"],
    });
    socketRef.current = newSocket;
    setSocket(newSocket);
    newSocket.on("getOnlineUsers", setOnlineUsers);
  }, []);

  const checkAuth = useCallback(async (authToken) => {
    try {
      const { data } = await axios.get("/api/auth/check");
      if (data.success) {
        setAuthUser(data.user);
        connectSocket(data.user, authToken);
      } else {
        localStorage.removeItem("token");
        delete axios.defaults.headers.common.token;
        setToken(null);
      }
    } catch (error) {
      console.error("Auth check failed:", error.response?.data?.message || error.message);
      localStorage.removeItem("token");
      delete axios.defaults.headers.common.token;
      setToken(null);
      setAuthUser(null);
    } finally {
      setIsAuthLoading(false);
    }
  }, [connectSocket]);

  const login = useCallback(async (state, credentials) => {
    try {
      const { data } = await axios.post(`/api/auth/${state}`, credentials);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }

      axios.defaults.headers.common.token = data.token;
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setAuthUser(data.userData);
      connectSocket(data.userData, data.token);
      toast.success(data.message);
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return false;
    }
  }, [connectSocket]);

  const requestPhoneOtp = useCallback(async (details) => {
    try {
      const { data } = await axios.post("/api/auth/send-otp", details);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }
      toast.success(data.message);
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || "Could not send verification code");
      return false;
    }
  }, []);

  const verifyPhoneOtp = useCallback(async (details) => {
    try {
      const { data } = await axios.post("/api/auth/verify-otp", details);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }

      axios.defaults.headers.common.token = data.token;
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setAuthUser(data.userData);
      connectSocket(data.userData, data.token);
      toast.success(data.message);
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || "Could not verify your number");
      return false;
    }
  }, [connectSocket]);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    delete axios.defaults.headers.common.token;
    setToken(null);
    setAuthUser(null);
    setOnlineUsers([]);
    socketRef.current?.disconnect();
    socketRef.current = null;
    setSocket(null);
    toast.success("Logged out successfully");
  }, []);

  const updateProfile = useCallback(async (body) => {
    try {
      const { data } = await axios.put("/api/auth/update-profile", body);
      if (!data.success) {
        toast.error(data.message);
        return false;
      }
      setAuthUser(data.user);
      toast.success("Profile updated successfully");
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setIsAuthLoading(false);
      return;
    }
    axios.defaults.headers.common.token = token;
    checkAuth(token);
  }, [token, checkAuth]);

  const value = useMemo(() => ({
    axios,
    authUser,
    isAuthLoading,
    onlineUsers,
    socket,
    login,
    requestPhoneOtp,
    verifyPhoneOtp,
    logout,
    updateProfile,
  }), [authUser, isAuthLoading, onlineUsers, socket, login, requestPhoneOtp, verifyPhoneOtp, logout, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
