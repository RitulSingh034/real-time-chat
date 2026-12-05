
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

    // Fetch messages, excluding those deleted by the current user
    const messages = await Message.find({
      conversationId,
      deletedFor: { $ne: userId },
    })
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
// EDIT MESSAGE
export const editMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { text } = req.body;
    const userId = req.user.id;

    // Validate new text
    if (!text || !text.trim()) {
      return res.status(400).json({
        message: "Message text cannot be empty",
      });
    }

    // Find message
    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        message: "Message not found",
      });
    }

    // Only sender can edit
    if (message.sender.toString() !== userId) {
      return res.status(403).json({
        message: "You can only edit your own messages",
      });
    }

    // Update message
    message.text = text.trim();
    message.isEdited = true;

    await message.save();

    return res.status(200).json({
      message: "Message edited successfully",
      data: message,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to edit message",
      error: error.message,
    });
  }
};
// DELETE MESSAGE FOR ME
export const deleteMessageForMe = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        message: "Message not found",
      });
    }

    const conversation = await Conversation.findById(
      message.conversationId
    );

    if (
      !conversation ||
      !conversation.members.some(
        (id) => id.toString() === userId
      )
    ) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

   message.deletedFor.addToSet(userId);

await message.save();

    return res.status(200).json({
      message: "Message deleted for you",
      deletedFor: message.deletedFor,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to delete message",
      error: error.message,
    });
  }
};

// DELETE MESSAGE FOR EVERYONE
export const deleteMessageForEveryone = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        message: "Message not found",
      });
    }

    if (message.sender.toString() !== userId) {
      return res.status(403).json({
        message: "You can only delete your own messages for everyone",
      });
    }

    message.isDeleted = true;
    message.text = "This message was deleted";

    await message.save();

    return res.status(200).json({
      message: "Message deleted for everyone",
      data: message,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to delete message",
      error: error.message,
    });
  }
};
