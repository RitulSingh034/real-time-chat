
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";
import User from "../models/User.js";

const initializeSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: "http://localhost:5173",
      methods: ["GET", "POST"],
    },
  });

  const onlineUsers = new Map();

  // AUTHENTICATE SOCKET
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;

      if (!token) {
        return next(new Error("Authentication token missing"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;

      next();
    } catch (error) {
      next(new Error("Invalid or expired token"));
    }
  });

  // HANDLE CONNECTION
  io.on("connection", async (socket) => {
    console.log("Authenticated user connected:", socket.userId);

    socket.join(socket.userId);

    try {
      await User.findByIdAndUpdate(socket.userId, {
        lastSeen: null,
      });
    } catch (error) {
      console.error("Error clearing last seen:", error);
    }

    let userSockets = onlineUsers.get(socket.userId) || new Set();
    const wasOffline = userSockets.size === 0;

    userSockets.add(socket.id);
    onlineUsers.set(socket.userId, userSockets);

    if (wasOffline) {
      io.emit("userStatusChanged", {
        userId: socket.userId,
        status: "online",
      });
    }

    socket.emit("onlineUsers", Array.from(onlineUsers.keys()));

    // JOIN CONVERSATION
    socket.on("joinConversation", async (conversationId) => {
      try {
        const conversation = await Conversation.findById(conversationId);

        if (!conversation) {
          return socket.emit("socketError", {
            message: "Conversation not found",
          });
        }

        const isMember = conversation.members.some(
          (memberId) => memberId.toString() === socket.userId
        );

        if (!isMember) {
          return socket.emit("socketError", {
            message: "You are not a member of this conversation",
          });
        }

        socket.join(conversationId);
      } catch (error) {
        console.error("Join conversation error:", error);
      }
    });

    // SEND MESSAGE
    socket.on("sendMessage", async (data) => {
      try {
        const { conversationId, text } = data || {};

        if (
          typeof conversationId !== "string" ||
          typeof text !== "string" ||
          !text.trim()
        ) {
          return socket.emit("socketError", {
            message: "Conversation ID and message text are required",
          });
        }

        const conversation = await Conversation.findById(conversationId);

        if (!conversation) {
          return socket.emit("socketError", {
            message: "Conversation not found",
          });
        }

        const isMember = conversation.members.some(
          (memberId) => memberId.toString() === socket.userId
        );

        if (!isMember) {
          return socket.emit("socketError", {
            message: "Access denied",
          });
        }

        const message = await Message.create({
          conversationId,
          sender: socket.userId,
          text: text.trim(),
          readBy: [socket.userId],
        });

        conversation.lastMessage = message._id;
        await conversation.save();

        const populatedMessage = await message.populate(
          "sender",
          "username profilePicture"
        );

        const messageData = {
          ...populatedMessage.toObject(),
          senderId: socket.userId,
        };

        socket.to(conversationId).emit("newMessage", messageData);
        socket.emit("messageSent", messageData);

        conversation.members.forEach((memberId) => {
          io.to(memberId.toString()).emit("conversationUpdated", {
            conversationId,
            message: messageData,
          });
        });

        console.log("Message sent successfully:", message._id);
      } catch (error) {
        console.error("Send message error:", error);

        socket.emit("socketError", {
          message: "Failed to send message",
        });
      }
    });

    // HANDLE DISCONNECTION
    socket.on("disconnect", async () => {
      const userSockets = onlineUsers.get(socket.userId);

      if (userSockets) {
        userSockets.delete(socket.id);

        if (userSockets.size === 0) {
          onlineUsers.delete(socket.userId);

          try {
            const updatedUser = await User.findByIdAndUpdate(
              socket.userId,
              { lastSeen: new Date() },
              { new: true }
            );

            console.log("LAST SEEN SAVED:", updatedUser?.lastSeen);

            io.emit("userStatusChanged", {
              userId: socket.userId,
              status: "offline",
              lastSeen: updatedUser?.lastSeen,
            });
          } catch (error) {
            console.error("Error updating last seen:", error);
          }
        }
      }

      console.log("User disconnected:", socket.userId);
    });
  });

  return io;
};

export default initializeSocket;
