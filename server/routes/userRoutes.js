
import express from "express";
import {
  getMyProfile,
  searchUsers,
} from "../controllers/userController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/me", authMiddleware, getMyProfile);
router.get("/search", authMiddleware, searchUsers);

export default router;
