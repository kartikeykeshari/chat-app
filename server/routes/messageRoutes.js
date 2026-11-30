import express from "express";
import { protectRoute } from "../middleware/auth.js";
import { deleteMessage, editMessage, getMessages, getUsersForSidebar, markMessageAsDelivered, markMessageAsSeen, sendMessage } from "../controllers/messageController.js";

const messageRouter = express.Router();

messageRouter.get("/users", protectRoute, getUsersForSidebar);
messageRouter.get("/:id", protectRoute, getMessages);
messageRouter.put("/mark/:id", protectRoute, markMessageAsSeen);
messageRouter.put("/delivered/:id", protectRoute, markMessageAsDelivered);
messageRouter.put("/edit/:id", protectRoute, editMessage);
messageRouter.delete("/:id", protectRoute, deleteMessage);
messageRouter.post("/send/:id", protectRoute, sendMessage);

export default messageRouter;
