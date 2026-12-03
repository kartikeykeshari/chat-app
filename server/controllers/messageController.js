import mongoose from "mongoose";
import Message from "../models/Message.js";
import User from "../models/User.js";
import cloudinary from "../lib/cloudinary.js";
import { io, userSocketMap } from "../server.js";
import { normalizePhoneNumber } from "./otpController.js";

const allowedMediaTypes = {
  image: { maxBytes: 8 * 1024 * 1024, mime: /^image\/(jpeg|png|webp|gif)$/ },
  video: { maxBytes: 15 * 1024 * 1024, mime: /^video\/(mp4|webm|quicktime)$/ },
  document: {
    maxBytes: 10 * 1024 * 1024,
    mime: /^(application\/pdf|application\/msword|application\/vnd\.(openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|ms-excel|ms-powerpoint)|text\/(plain|csv))$/,
  },
};

const uploadMessageMedia = async (attachment) => {
  const type = attachment?.type;
  const fileName = typeof attachment?.fileName === "string" ? attachment.fileName.trim().slice(0, 160) : "";
  const mimeType = typeof attachment?.mimeType === "string" ? attachment.mimeType.toLowerCase() : "";
  const dataUrl = typeof attachment?.dataUrl === "string" ? attachment.dataUrl : "";
  const mediaPolicy = allowedMediaTypes[type];
  const dataUrlMime = dataUrl.match(/^data:([^;,]+);base64,/)?.[1]?.toLowerCase();
  if (!mediaPolicy || !fileName || !mediaPolicy.mime.test(mimeType) || dataUrlMime !== mimeType) {
    throw new Error("This file type is not supported");
  }
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const size = Math.floor((base64.length * 3) / 4);
  if (!dataUrl.startsWith("data:") || size <= 0 || size > mediaPolicy.maxBytes) {
    throw new Error("This file is too large to send");
  }

  const resourceType = type === "video" ? "video" : type === "document" ? "raw" : "image";
  const upload = await cloudinary.uploader.upload(dataUrl, {
    resource_type: resourceType,
    folder: "chat-app/messages",
    use_filename: true,
    unique_filename: true,
    filename_override: fileName,
  });
  return {
    type,
    url: upload.secure_url,
    fileName,
    mimeType,
    size,
    publicId: upload.public_id,
    resourceType,
  };
};

const validCoordinates = (location) => Number.isFinite(location?.latitude)
  && location.latitude >= -90 && location.latitude <= 90
  && Number.isFinite(location?.longitude)
  && location.longitude >= -180 && location.longitude <= 180;

const emitToConversation = (message, event, payload) => {
  const socketIds = new Set([
    userSocketMap[message.senderId.toString()],
    userSocketMap[message.receiverId.toString()],
  ].filter(Boolean));
  for (const socketId of socketIds) io.to(socketId).emit(event, payload);
};

const deleteCloudinaryAsset = async (asset) => {
  const assetUrl = typeof asset === "string" ? asset : asset?.url;
  if (!assetUrl) return;
  try {
    const url = new URL(assetUrl);
    if (url.hostname !== "res.cloudinary.com") return;
    if (asset?.publicId) {
      await cloudinary.uploader.destroy(asset.publicId, { resource_type: asset.resourceType || "image" });
      return;
    }
    const uploadPath = url.pathname.split("/upload/")[1];
    if (!uploadPath) return;
    const publicId = uploadPath
      .replace(/^v\d+\//, "")
      .replace(/\.[^/.]+$/, "");
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch (error) {
    console.error("Unable to remove stored image:", error.message);
  }
};

export const getUsersForSidebar = async (req, res) => {
  try {
    const userId = req.user._id;
    const [users, unreadCounts] = await Promise.all([
      User.find({ _id: { $ne: userId } })
        .select("fullName profilePic bio")
        .sort({ fullName: 1 })
        .lean(),
      Message.aggregate([
        { $match: { receiverId: userId, senderId: { $ne: userId }, seen: false } },
        { $group: { _id: "$senderId", count: { $sum: 1 } } },
      ]),
    ]);

    const unseenMessages = Object.fromEntries(
      unreadCounts.map(({ _id, count }) => [_id.toString(), count])
    );
    res.json({ success: true, users, unseenMessages });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to load users" });
  }
};

export const searchUserByPhone = async (req, res) => {
  const phone = normalizePhoneNumber(req.query.phone);
  if (!phone) return res.status(400).json({ success: false, message: "Enter a complete phone number with country code" });

  try {
    const user = await User.findOne({ phone, _id: { $ne: req.user._id } })
      .select("fullName profilePic bio")
      .lean();
    res.json({ success: true, user: user || null });
  } catch (error) {
    console.error("Phone contact search failed:", error.message);
    res.status(500).json({ success: false, message: "Could not search for this phone number" });
  }
};

export const getMessages = async (req, res) => {
  try {
    const { id: selectedUserId } = req.params;
    if (!mongoose.isValidObjectId(selectedUserId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const myId = req.user._id;
    const newlyStatused = await Message.find({
      senderId: selectedUserId,
      receiverId: myId,
      $or: [{ delivered: { $ne: true } }, { seen: false }],
    }).select("_id senderId receiverId").lean();

    if (newlyStatused.length) {
      await Message.updateMany(
        { _id: { $in: newlyStatused.map(({ _id }) => _id) } },
        { $set: { delivered: true, seen: true } }
      );
      newlyStatused.forEach((message) => emitToConversation(message, "messageStatusUpdated", {
        _id: message._id,
        delivered: true,
        seen: true,
      }));
    }

    const messages = await Message.find({
      $and: [
        { $or: [
          { senderId: myId, receiverId: selectedUserId },
          { senderId: selectedUserId, receiverId: myId },
        ] },
        { hiddenFor: { $ne: myId } },
      ],
    }).sort({ createdAt: 1 }).lean();

    res.json({ success: true, messages });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to load messages" });
  }
};

export const markMessageAsSeen = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID" });
    }

    const message = await Message.findOneAndUpdate(
      { _id: id, receiverId: req.user._id },
      { $set: { delivered: true, seen: true } },
      { new: true }
    ).select("_id senderId receiverId delivered seen");

    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }
    emitToConversation(message, "messageStatusUpdated", {
      _id: message._id,
      delivered: true,
      seen: true,
    });
    res.json({ success: true });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to update message" });
  }
};

export const markMessageAsDelivered = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID" });
    }

    const message = await Message.findOneAndUpdate(
      { _id: id, receiverId: req.user._id, delivered: { $ne: true } },
      { $set: { delivered: true } },
      { new: true }
    ).select("_id senderId receiverId delivered seen");

    if (message) {
      emitToConversation(message, "messageStatusUpdated", {
        _id: message._id,
        delivered: true,
        seen: Boolean(message.seen),
      });
    }
    res.json({ success: true });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to update delivery status" });
  }
};

export const sendMessage = async (req, res) => {
  try {
    const { text, media: attachment, location } = req.body;
    const receiverId = req.params.id;
    if (!mongoose.isValidObjectId(receiverId)) {
      return res.status(400).json({ success: false, message: "Invalid recipient ID" });
    }

    const messageText = typeof text === "string" ? text.trim() : "";
    if (!messageText && !attachment && !location) {
      return res.status(400).json({ success: false, message: "Add a message, attachment, or location" });
    }

    const receiver = await User.exists({ _id: receiverId });
    if (!receiver) return res.status(404).json({ success: false, message: "Recipient not found" });

    let media;
    if (attachment) {
      try {
        media = await uploadMessageMedia(attachment);
      } catch (error) {
        return res.status(400).json({ success: false, message: error.message || "Unable to upload this file" });
      }
    }

    let safeLocation;
    if (location) {
      if (!validCoordinates(location) || !["current", "live"].includes(location.kind)) {
        return res.status(400).json({ success: false, message: "Unable to share this location" });
      }
      safeLocation = {
        latitude: location.latitude,
        longitude: location.longitude,
        kind: location.kind,
        active: location.kind === "live",
        liveUntil: location.kind === "live" ? new Date(Date.now() + 15 * 60_000) : undefined,
        updatedAt: new Date(),
      };
    }

    const newMessage = await Message.create({
      senderId: req.user._id,
      receiverId,
      text: messageText || undefined,
      image: media?.type === "image" ? media.url : undefined,
      media,
      location: safeLocation,
    });

    const receiverSocketId = userSocketMap[receiverId];
    if (receiverSocketId) io.to(receiverSocketId).emit("newMessage", newMessage);

    res.status(201).json({ success: true, newMessage });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to send message" });
  }
};

export const updateLiveLocation = async (req, res) => {
  const { id } = req.params;
  const { latitude, longitude } = req.body || {};
  if (!mongoose.isValidObjectId(id) || !validCoordinates({ latitude, longitude })) {
    return res.status(400).json({ success: false, message: "Invalid location update" });
  }

  try {
    const message = await Message.findOneAndUpdate({
      _id: id,
      senderId: req.user._id,
      "location.kind": "live",
      "location.active": true,
      "location.liveUntil": { $gt: new Date() },
    }, {
      $set: { "location.latitude": latitude, "location.longitude": longitude, "location.updatedAt": new Date() },
    }, { new: true });
    if (!message) return res.status(404).json({ success: false, message: "Live location has ended" });
    const updatedMessage = message.toObject();
    emitToConversation(updatedMessage, "messageUpdated", updatedMessage);
    res.json({ success: true, message: updatedMessage });
  } catch (error) {
    console.error("Live location update failed:", error.message);
    res.status(500).json({ success: false, message: "Could not update live location" });
  }
};

export const stopLiveLocation = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid message ID" });

  try {
    const message = await Message.findOneAndUpdate({
      _id: id,
      senderId: req.user._id,
      "location.kind": "live",
      "location.active": true,
    }, { $set: { "location.active": false, "location.liveUntil": new Date() } }, { new: true });
    if (!message) return res.status(404).json({ success: false, message: "Live location has already ended" });
    const updatedMessage = message.toObject();
    emitToConversation(updatedMessage, "messageUpdated", updatedMessage);
    res.json({ success: true, message: updatedMessage });
  } catch (error) {
    console.error("Live location stop failed:", error.message);
    res.status(500).json({ success: false, message: "Could not stop live location" });
  }
};

export const editMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text, image } = req.body;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID" });
    }

    const message = await Message.findOne({ _id: id, senderId: req.user._id });
    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }
    if (text === undefined && image === undefined) {
      return res.status(400).json({ success: false, message: "No changes provided" });
    }
    if (text !== undefined && typeof text !== "string") {
      return res.status(400).json({ success: false, message: "Message text must be a string" });
    }

    const oldAsset = message.media || message.image;
    const oldImage = message.image;
    if (text !== undefined) message.text = text.trim() || undefined;
    if (image !== undefined) {
      if (typeof image !== "string" || !image.startsWith("data:image/")) {
        return res.status(400).json({ success: false, message: "Select a valid image" });
      }
      const uploadResponse = await cloudinary.uploader.upload(image);
      message.image = uploadResponse.secure_url;
      message.media = {
        type: "image",
        url: uploadResponse.secure_url,
        fileName: message.media?.fileName || "Image",
        mimeType: image.match(/^data:([^;,]+)/)?.[1] || "image/jpeg",
        size: Math.floor((image.length * 3) / 4),
        publicId: uploadResponse.public_id,
        resourceType: "image",
      };
    }
    if (!message.text && !message.image) {
      return res.status(400).json({ success: false, message: "A message must contain text or an image" });
    }

    message.editedAt = new Date();
    await message.save();
    const updatedMessage = message.toObject();
    emitToConversation(updatedMessage, "messageUpdated", updatedMessage);
    if (image !== undefined && oldAsset && oldImage !== message.image) {
      void deleteCloudinaryAsset(oldAsset);
    }
    res.json({ success: true, message: updatedMessage });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to edit message" });
  }
};

export const deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID" });
    }

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const userId = req.user._id.toString();
    if (message.senderId.toString() === userId) {
      const deletedMessage = await Message.findOneAndDelete({ _id: id, senderId: req.user._id });
      if (!deletedMessage) {
        return res.status(404).json({ success: false, message: "Message not found" });
      }
      emitToConversation(deletedMessage, "messageDeleted", {
        _id: id,
        senderId: deletedMessage.senderId.toString(),
        seen: deletedMessage.seen,
      });
      if (deletedMessage.media || deletedMessage.image) void deleteCloudinaryAsset(deletedMessage.media || deletedMessage.image);
      return res.json({ success: true, scope: "everyone", message: "Message deleted for everyone" });
    }

    if (message.receiverId.toString() !== userId) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    await Message.updateOne({ _id: id, receiverId: req.user._id }, { $addToSet: { hiddenFor: req.user._id } });
    const hiddenPayload = {
      _id: id,
      userId,
      senderId: message.senderId.toString(),
      seen: message.seen,
    };
    const receiverSocketId = userSocketMap[userId];
    if (receiverSocketId) io.to(receiverSocketId).emit("messageHidden", hiddenPayload);
    return res.json({ success: true, scope: "me", message: "Message deleted for you" });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to delete message" });
  }
};
