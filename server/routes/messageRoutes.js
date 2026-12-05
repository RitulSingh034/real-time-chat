
import express from "express";
import {
  sendMessage,
  getMessages,
  editMessage,
  deleteMessageForMe,
  deleteMessageForEveryone,
} from "../controllers/messageController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", authMiddleware, sendMessage);
router.get("/:conversationId", authMiddleware, getMessages);
router.put("/:messageId", authMiddleware, editMessage);

router.delete("/:messageId/me", authMiddleware, deleteMessageForMe);
router.delete("/:messageId/everyone", authMiddleware, deleteMessageForEveryone);

export default router;
