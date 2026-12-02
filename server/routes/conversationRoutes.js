

import express from "express";
import {
  createConversation,
  getMyConversations,
} from "../controllers/conversationController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Create or get a private conversation
router.post("/", authMiddleware, createConversation);

// Get all conversations of logged-in user
router.get("/", authMiddleware, getMyConversations);

export default router;
