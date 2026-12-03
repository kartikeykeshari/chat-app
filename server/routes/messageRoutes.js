import express from "express";
import { protectRoute } from "../middleware/auth.js";
import { deleteMessage, editMessage, getMessages, getUsersForSidebar, markMessageAsDelivered, markMessageAsSeen, searchUserByPhone, sendMessage, stopLiveLocation, updateLiveLocation } from "../controllers/messageController.js";

const messageRouter = express.Router();

messageRouter.get("/users", protectRoute, getUsersForSidebar);
messageRouter.get("/users/search", protectRoute, searchUserByPhone);
messageRouter.get("/:id", protectRoute, getMessages);
messageRouter.put("/mark/:id", protectRoute, markMessageAsSeen);
messageRouter.put("/delivered/:id", protectRoute, markMessageAsDelivered);
messageRouter.put("/edit/:id", protectRoute, editMessage);
messageRouter.put("/live-location/:id", protectRoute, updateLiveLocation);
messageRouter.put("/live-location/:id/stop", protectRoute, stopLiveLocation);
messageRouter.delete("/:id", protectRoute, deleteMessage);
messageRouter.post("/send/:id", protectRoute, sendMessage);

export default messageRouter;
