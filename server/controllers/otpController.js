import User from "../models/User.js";
import { generateToken } from "../lib/utils.js";

const otpSendWindows = new Map();
const otpSendIpWindows = new Map();
const otpVerifyWindows = new Map();
const OTP_COOLDOWN_MS = 30_000;
const OTP_ATTEMPT_WINDOW_MS = 15 * 60_000;
const OTP_MAX_ATTEMPTS = 8;

export const normalizePhoneNumber = (value) => {
  if (typeof value !== "string") return null;
  const phone = value.trim().replace(/[\s().-]/g, "");
  const international = phone.startsWith("00") ? `+${phone.slice(2)}` : phone;
  if (!international.startsWith("+")) return null;
  const digits = international.slice(1);
  if (!/^\d{8,15}$/.test(digits) || digits.startsWith("0")) return null;
  return `+${digits}`;
};

const msg91Config = () => ({
  authKey: process.env.MSG91_AUTH_KEY?.trim(),
  templateId: process.env.MSG91_OTP_TEMPLATE_ID?.trim(),
});

const msg91Request = async (url) => {
  const { authKey } = msg91Config();
  const response = await fetch(url, {
    headers: {
      authkey: authKey,
      accept: "application/json",
      "content-type": "application/json",
    },
  });
  const result = await response.json().catch(() => ({}));
  return { response, result };
};

export const sendPhoneOtp = async (req, res) => {
  const phone = normalizePhoneNumber(req.body?.phone);
  const mode = req.body?.mode;
  const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
  if (!phone || !["login", "signup"].includes(mode)) {
    return res.status(400).json({ success: false, message: "Enter a valid phone number with its country code" });
  }
  if (mode === "signup" && (fullName.length < 2 || fullName.length > 80)) {
    return res.status(400).json({ success: false, message: "Enter your name to create an account" });
  }

  const { authKey, templateId } = msg91Config();
  if (!authKey || !templateId) {
    return res.status(503).json({ success: false, message: "Phone verification is not configured yet" });
  }

  const ipKey = req.ip || req.socket?.remoteAddress || "unknown";
  const ipWindow = otpSendIpWindows.get(ipKey);
  const now = Date.now();
  const activeIpWindow = !ipWindow || now - ipWindow.startedAt > OTP_ATTEMPT_WINDOW_MS
    ? { startedAt: now, count: 0 }
    : ipWindow;
  if (activeIpWindow.count >= 10) {
    otpSendIpWindows.set(ipKey, activeIpWindow);
    return res.status(429).json({ success: false, message: "Too many verification requests. Try again later" });
  }
  activeIpWindow.count += 1;
  otpSendIpWindows.set(ipKey, activeIpWindow);

  const lastSent = otpSendWindows.get(phone) || 0;
  const remainingSeconds = Math.ceil((lastSent + OTP_COOLDOWN_MS - Date.now()) / 1000);
  if (remainingSeconds > 0) {
    return res.status(429).json({ success: false, message: `Please wait ${remainingSeconds} seconds before requesting another code` });
  }

  try {
    const url = new URL("https://control.msg91.com/api/v5/otp");
    url.searchParams.set("template_id", templateId);
    url.searchParams.set("mobile", phone.slice(1));
    url.searchParams.set("otp_length", "6");
    url.searchParams.set("otp_expiry", "5");
    const { response, result } = await msg91Request(url);
    if (!response.ok || result.type !== "success") {
      console.error("MSG91 could not send an OTP:", response.status, result.message || result.message_type || "Request failed");
      return res.status(502).json({ success: false, message: "Could not send a verification code. Please try again" });
    }

    otpSendWindows.set(phone, Date.now());
    res.json({ success: true, message: "Verification code sent" });
  } catch (error) {
    console.error("OTP provider request failed:", error.message);
    res.status(502).json({ success: false, message: "Could not reach the verification service" });
  }
};

export const verifyPhoneOtp = async (req, res) => {
  const phone = normalizePhoneNumber(req.body?.phone);
  const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
  const mode = req.body?.mode;
  const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
  const bio = typeof req.body?.bio === "string" ? req.body.bio.trim().slice(0, 280) : "";
  if (!phone || !/^\d{4,9}$/.test(otp) || !["login", "signup"].includes(mode)) {
    return res.status(400).json({ success: false, message: "Enter your phone number and verification code" });
  }
  if (mode === "signup" && (fullName.length < 2 || fullName.length > 80)) {
    return res.status(400).json({ success: false, message: "Enter your name to create an account" });
  }

  const { authKey } = msg91Config();
  if (!authKey) {
    return res.status(503).json({ success: false, message: "Phone verification is not configured yet" });
  }

  const now = Date.now();
  const attempts = otpVerifyWindows.get(phone);
  const current = !attempts || now - attempts.startedAt > OTP_ATTEMPT_WINDOW_MS
    ? { startedAt: now, count: 0 }
    : attempts;
  if (current.count >= OTP_MAX_ATTEMPTS) {
    otpVerifyWindows.set(phone, current);
    return res.status(429).json({ success: false, message: "Too many code attempts. Request a new code later" });
  }
  current.count += 1;
  otpVerifyWindows.set(phone, current);

  try {
    const url = new URL("https://control.msg91.com/api/v5/otp/verify");
    url.searchParams.set("mobile", phone.slice(1));
    url.searchParams.set("otp", otp);
    const { response, result } = await msg91Request(url);
    if (!response.ok || result.type !== "success") {
      return res.status(400).json({ success: false, message: result.message || "That code is invalid or expired" });
    }

    let user;
    if (mode === "signup") {
      const existingUser = await User.findOne({ phone });
      if (existingUser) {
        return res.status(409).json({ success: false, message: "An account already uses this phone number. Log in instead" });
      }
      user = await User.create({ phone, fullName, bio });
    } else {
      user = await User.findOne({ phone });
      if (!user) {
        return res.status(404).json({ success: false, message: "No account uses this number yet. Create an account first" });
      }
    }

    otpVerifyWindows.delete(phone);
    const userData = user.toObject();
    delete userData.password;
    res.json({
      success: true,
      userData,
      token: generateToken(user._id),
      message: mode === "signup" ? "Account created successfully" : "Logged in successfully",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "An account already uses this phone number" });
    }
    console.error("Phone verification failed:", error.message);
    res.status(500).json({ success: false, message: "Could not complete phone verification" });
  }
};
