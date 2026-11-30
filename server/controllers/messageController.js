import mongoose from "mongoose";
import Message from "../models/Message.js";
import User from "../models/User.js";
import cloudinary from "../lib/cloudinary.js";
import { io, userSocketMap } from "../server.js";

const emitToConversation = (message, event, payload) => {
  const socketIds = new Set([
    userSocketMap[message.senderId.toString()],
    userSocketMap[message.receiverId.toString()],
  ].filter(Boolean));
  for (const socketId of socketIds) io.to(socketId).emit(event, payload);
};

const deleteCloudinaryImage = async (imageUrl) => {
  if (!imageUrl) return;
  try {
    const url = new URL(imageUrl);
    if (url.hostname !== "res.cloudinary.com") return;
    const uploadPath = url.pathname.split("/upload/")[1];
    if (!uploadPath) return;
    const publicId = uploadPath
      .replace(/^v\d+\//, "")
      .replace(/\.[^/.]+$/, "");
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error("Unable to remove stored image:", error.message);
  }
};

export const getUsersForSidebar = async (req, res) => {
  try {
    const userId = req.user._id;
    const [users, unreadCounts] = await Promise.all([
      User.find({ _id: { $ne: userId } })
        .select("-password")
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
    const { text, image } = req.body;
    const receiverId = req.params.id;
    if (!mongoose.isValidObjectId(receiverId)) {
      return res.status(400).json({ success: false, message: "Invalid recipient ID" });
    }

    const messageText = typeof text === "string" ? text.trim() : "";
    if (!messageText && !image) {
      return res.status(400).json({ success: false, message: "Message cannot be empty" });
    }

    let imageUrl;
    if (image) {
      const uploadResponse = await cloudinary.uploader.upload(image);
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = await Message.create({
      senderId: req.user._id,
      receiverId,
      text: messageText || undefined,
      image: imageUrl,
    });

    const receiverSocketId = userSocketMap[receiverId];
    if (receiverSocketId) io.to(receiverSocketId).emit("newMessage", newMessage);

    res.status(201).json({ success: true, newMessage });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: "Unable to send message" });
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

    const oldImage = message.image;
    if (text !== undefined) message.text = text.trim() || undefined;
    if (image !== undefined) {
      if (typeof image !== "string" || !image.startsWith("data:image/")) {
        return res.status(400).json({ success: false, message: "Select a valid image" });
      }
      const uploadResponse = await cloudinary.uploader.upload(image);
      message.image = uploadResponse.secure_url;
    }
    if (!message.text && !message.image) {
      return res.status(400).json({ success: false, message: "A message must contain text or an image" });
    }

    message.editedAt = new Date();
    await message.save();
    const updatedMessage = message.toObject();
    emitToConversation(updatedMessage, "messageUpdated", updatedMessage);
    if (image !== undefined && oldImage && oldImage !== message.image) {
      void deleteCloudinaryImage(oldImage);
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
      if (deletedMessage.image) void deleteCloudinaryImage(deletedMessage.image);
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
