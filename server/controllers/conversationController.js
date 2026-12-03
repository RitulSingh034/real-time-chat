
import Conversation from "../models/Conversation.js";
import User from "../models/User.js";

// CREATE OR GET PRIVATE CONVERSATION
export const createConversation = async (req, res) => {
  try {
    const { receiverId } = req.body;
    const senderId = req.user.id;

    // CHECK RECEIVER ID
    if (!receiverId) {
      return res.status(400).json({
        message: "Receiver ID is required",
      });
    }

    // CHECK WHETHER RECEIVER EXISTS
    const receiver = await User.findById(receiverId);

    if (!receiver) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    // PREVENT CHATTING WITH YOURSELF
    if (senderId === receiverId) {
      return res.status(400).json({
        message: "You cannot chat with yourself",
      });
    }

    // CHECK WHETHER CONVERSATION ALREADY EXISTS
    let conversation = await Conversation.findOne({
      members: { $all: [senderId, receiverId], $size: 2 },
      isGroup: false,
    }).populate(
      "members",
      "username email profilePicture lastSeen"
    );

    if (conversation) {
      return res.status(200).json({
        message: "Conversation already exists",
        conversation,
      });
    }

    // CREATE NEW CONVERSATION
    conversation = await Conversation.create({
      members: [senderId, receiverId],
      isGroup: false,
    });

    conversation = await conversation.populate(
      "members",
      "username email profilePicture lastSeen"
    );

    return res.status(201).json({
      message: "Conversation created successfully",
      conversation,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to create conversation",
      error: error.message,
    });
  }
};

// GET ALL MY CONVERSATIONS
export const getMyConversations = async (req, res) => {
  try {
    const userId = req.user.id;

    const conversations = await Conversation.find({
      members: userId,
    })
      .populate(
        "members",
        "username email profilePicture lastSeen"
      )
      .populate({
        path: "lastMessage",
        populate: {
          path: "sender",
          select: "username",
        },
      })
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      message: "Conversations fetched successfully",
      conversations,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch conversations",
      error: error.message,
    });
  }
};
