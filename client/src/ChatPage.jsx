
import { useEffect, useState } from "react";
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

  const currentUser = JSON.parse(
    localStorage.getItem("user") || "{}"
  );

  const currentUserId = String(
    currentUser.id || currentUser._id || ""
  );
  console.log("CURRENT LOGGED-IN USER:", currentUser);
  console.log("CURRENT USER ID:", currentUserId);
  // Extract a user ID safely
  const getUserId = (user) => {
    if (!user) return "";

    if (typeof user === "object") {
      return String(user._id || user.id || user.userId || "");
    }

    return String(user);
  };

  // Create or open conversation
  useEffect(() => {
    if (!selectedUser?._id) return;

    const createOrOpenConversation = async () => {
      try {
        const token = localStorage.getItem("token");

        setError("");
        setMessages([]);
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

  // Load messages and join conversation
  useEffect(() => {
    const token = localStorage.getItem("token");
    const socket = getSocket();

    if (!token || !socket?.connected || !conversationId) return;

    setMessages([]);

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

    socket.on("newMessage", handleNewMessage);
    socket.on("messageSent", handleMessageSent);

    socket.emit("joinConversation", conversationId);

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

        const fetchedMessages = response.data.messages || [];
        setMessages(fetchedMessages);
      } catch (err) {
        console.error("Could not fetch messages:", err);
      }
    };

    fetchMessages();

    return () => {
      cancelled = true;
      socket.off("newMessage", handleNewMessage);
      socket.off("messageSent", handleMessageSent);
    };
  }, [conversationId]);

  // Send message
  const sendMessage = () => {
    const socket = getSocket();

    if (!text.trim() || !socket?.connected || !conversationId) {
      return;
    }

    socket.emit("sendMessage", {
      conversationId,
      text: text.trim(),
    });

    setText("");
  };

  // Logout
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
          // Use the populated MongoDB sender first
          const senderId =
            getUserId(message.sender) ||
            getUserId(message.senderId);

          const isOwnMessage =
            senderId !== "" && senderId === currentUserId;

          return (
            <div
              key={message._id}
              className={`message ${
                isOwnMessage ? "own-message" : "other-message"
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
              </small>
            </div>
          );
        })}
      </div>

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
          onChange={(e) => setText(e.target.value)}
        />

        <button type="submit">Send</button>
      </form>
    </div>
  );
}

export default ChatPage;
