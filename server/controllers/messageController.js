
import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";

// SEND MESSAGE
export const sendMessage = async (req, res) => {
  try {
    const { conversationId, text } = req.body;
    const senderId = req.user.id;

    // Validate input
    if (!conversationId || !text || !text.trim()) {
      return res.status(400).json({
        message: "Conversation ID and message text are required",
      });
    }


    // Check whether conversation exists
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found",
      });
    }

    // Check whether logged-in user belongs to conversation
    const isMember = conversation.members.some(
      (memberId) => memberId.toString() === senderId
    );

    if (!isMember) {
      return res.status(403).json({
        message: "You are not a member of this conversation",
      });
    }

    // Save message
    const message = await Message.create({
      conversationId,
      sender: senderId,
      text: text.trim(),
      readBy: [senderId],
    });

    // Update conversation's latest message
    conversation.lastMessage = message._id;
    await conversation.save();

    return res.status(201).json({
      message: "Message sent successfully",
      data: message,
    });

  } catch (error) {
    return res.status(500).json({
      message: "Failed to send message",
      error: error.message,
    });
  }
};

// GET ALL MESSAGES
export const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.id;

    // Find conversation
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found",
      });
    }

    // Check membership
    const isMember = conversation.members.some(
      (memberId) => memberId.toString() === userId
    );

    if (!isMember) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    // Fetch messages
    const messages = await Message.find({ conversationId })
      .populate("sender", "username profilePicture")
      .sort({ createdAt: 1 });

    return res.status(200).json({
      message: "Messages fetched successfully",
      messages,
    });

  } catch (error) {
    return res.status(500).json({
      message: "Failed to fetch messages",
      error: error.message,
    });
  }
};

