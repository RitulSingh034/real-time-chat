
import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { getSocket } from "./socket";
import "./ChatPage.css";

function ChatPage({ selectedUser }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [conversationId, setConversationId] = useState(
    "6b100e3d5b3bedc93389a9a3"
  );
  const [activeUser, setActiveUser] = useState(null);
  const [error, setError] = useState("");
  const [typingUserId, setTypingUserId] = useState("");

  const typingTimer = useRef(null);

  const currentUser = JSON.parse(
    localStorage.getItem("user") || "{}"
  );

  const currentUserId = String(
    currentUser.id || currentUser._id || ""
  );

  const getUserId = (user) => {
    if (!user) return "";

    if (typeof user === "object") {
      return String(user._id || user.id || user.userId || "");
    }

    return String(user);
  };

  // CREATE OR OPEN CONVERSATION
  useEffect(() => {
    if (!selectedUser?._id) return;

    const createOrOpenConversation = async () => {
      try {
        const token = localStorage.getItem("token");

        setError("");
        setMessages([]);
        setText("");
        setTypingUserId("");
        setActiveUser(selectedUser);

        const response = await axios.post(
          "http://localhost:5001/api/conversations",
          { receiverId: selectedUser._id },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        setConversationId(response.data.conversation._id);
      } catch (err) {
        console.error("Conversation error:", err);
        setError(
          err.response?.data?.message ||
          "Could not open conversation."
        );
      }
    };

    createOrOpenConversation();
  }, [selectedUser]);

  // LOAD MESSAGES AND JOIN CONVERSATION
  useEffect(() => {
    const token = localStorage.getItem("token");
    const socket = getSocket();

    if (!token || !socket?.connected || !conversationId) return;

    setMessages([]);
    setTypingUserId("");

    const addMessage = (message) => {
      const messageConversationId = getUserId(
        message.conversationId
      );

      if (messageConversationId !== conversationId) return;

      setMessages((prev) => {
        if (prev.some((item) => item._id === message._id)) {
          return prev;
        }

        return [...prev, message];
      });
    };

    const handleNewMessage = (message) => addMessage(message);
    const handleMessageSent = (message) => addMessage(message);

    // RECEIVE TYPING EVENT
    const handleUserTyping = (data) => {
      if (
        data.conversationId !== conversationId ||
        String(data.userId) === currentUserId
      ) {
        return;
      }

      setTypingUserId(String(data.userId));
    };

    // RECEIVE STOP TYPING EVENT
    const handleUserStoppedTyping = (data) => {
      if (data.conversationId !== conversationId) return;

      setTypingUserId((previous) =>
        previous === String(data.userId) ? "" : previous
      );
    };

    socket.on("newMessage", handleNewMessage);
    socket.on("messageSent", handleMessageSent);
    socket.on("userTyping", handleUserTyping);
    socket.on("userStoppedTyping", handleUserStoppedTyping);

    socket.emit("joinConversation", conversationId, () => {
      socket.emit("markMessagesRead", conversationId);
    });
    let cancelled = false;

    const fetchMessages = async () => {
      try {
        const response = await axios.get(
          `http://localhost:5001/api/messages/${conversationId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (cancelled) return;

        setMessages(response.data.messages || []);
      } catch (err) {
        console.error("Could not fetch messages:", err);
      }
    };

    fetchMessages();

    return () => {
      cancelled = true;

      socket.off("newMessage", handleNewMessage);
      socket.off("messageSent", handleMessageSent);
      socket.off("userTyping", handleUserTyping);
      socket.off("userStoppedTyping", handleUserStoppedTyping);

      clearTimeout(typingTimer.current);
    };
  }, [conversationId, currentUserId]);

  // HANDLE INPUT AND TYPING EVENT
  const handleTyping = (e) => {
    const value = e.target.value;
    setText(value);

    const socket = getSocket();

    if (!socket?.connected || !conversationId) return;

    clearTimeout(typingTimer.current);

    if (!value.trim()) {
      socket.emit("stopTyping", conversationId);
      return;
    }

    socket.emit("typing", conversationId);

    // STOP TYPING AFTER 1 SECOND OF INACTIVITY
    typingTimer.current = setTimeout(() => {
      socket.emit("stopTyping", conversationId);
    }, 1000);
  };

  // SEND MESSAGE
  const sendMessage = () => {
    const socket = getSocket();

    if (!text.trim() || !socket?.connected || !conversationId) {
      return;
    }

    clearTimeout(typingTimer.current);
    socket.emit("stopTyping", conversationId);

    socket.emit("sendMessage", {
      conversationId,
      text: text.trim(),
    });

    setText("");
    setTypingUserId("");
  };

  // LOGOUT
  const handleLogout = () => {
    const socket = getSocket();

    if (socket) socket.disconnect();

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    window.location.reload();
  };

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h1>Echo Chat</h1>
        <button onClick={handleLogout}>Logout</button>
      </div>

      {activeUser && (
        <div className="active-chat-user">
          Chatting with: {activeUser.username}
        </div>
      )}

      {error && <p className="search-message">{error}</p>}

      <div className="messages-container">
        {messages.map((message) => {
          const senderId =
            getUserId(message.sender) ||
            getUserId(message.senderId);

          const isOwnMessage =
            senderId !== "" && senderId === currentUserId;

          return (
            <div
              key={message._id}
              className={`message ${isOwnMessage ? "own-message" : "other-message"
                }`}
              style={{
                alignSelf: isOwnMessage ? "flex-end" : "flex-start",
                marginLeft: isOwnMessage ? "auto" : "0",
                marginRight: isOwnMessage ? "0" : "auto",
              }}
            >
              <div className="message-sender">
                {message.sender?.username || "User"}
              </div>

              <p className="message-text">{message.text}</p>

              <small className="message-time">
                {message.createdAt
                  ? new Date(message.createdAt).toLocaleTimeString(
                    [],
                    {
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )
                  : ""}
                {isOwnMessage &&
                  message.readBy?.some(
                    (userId) => String(userId._id || userId) === getUserId(selectedUser)
                  ) && (
                    <small className="read-receipt">Seen ✓✓</small>
                  )}
              </small>
            </div>
          );
        })}
      </div>

      {/* TYPING INDICATOR */}
      {typingUserId === getUserId(selectedUser) && (
        <p className="typing-indicator">
          {selectedUser?.username} is typing...
        </p>
      )}

      <form
        className="message-form"
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
      >
        <input
          type="text"
          placeholder="Type a message..."
          value={text}
          onChange={handleTyping}
        />

        <button type="submit">Send</button>
      </form>
    </div>
  );
}

export default ChatPage;
