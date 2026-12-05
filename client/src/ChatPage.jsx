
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
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editText, setEditText] = useState("");
  const [activeMessageId, setActiveMessageId] = useState(null);
  useEffect(() => {
  const handleClickOutside = (event) => {
    if (
      !event.target.closest(
        ".message-actions, .message-options-button"
      )
    ) {
      setActiveMessageId(null);
    }
  };

  document.addEventListener("mousedown", handleClickOutside);

  return () => {
    document.removeEventListener("mousedown", handleClickOutside);
  };
}, []);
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

      // Automatically mark incoming messages as read
      if (String(message.sender?._id || message.senderId) !== currentUserId) {
        getSocket().emit("markMessagesRead", conversationId);
      }
    };

    const handleNewMessage = (message) => addMessage(message);
    const handleMessageSent = (message) => addMessage(message);
    // RECEIVE EDITED MESSAGE
    const handleMessageEdited = (updatedMessage) => {
      setMessages((prev) =>
        prev.map((message) =>
          message._id === updatedMessage._id
            ? updatedMessage
            : message
        )
      );
    };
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
    // RECEIVE LIVE READ RECEIPT
    const handleMessagesRead = (data) => {
      if (data.conversationId !== conversationId) return;

      setMessages((prev) =>
        prev.map((message) => {
          const senderId =
            getUserId(message.sender) ||
            getUserId(message.senderId);

          // Update only messages sent by the current user
          if (senderId !== currentUserId) return message;

          const alreadyRead = message.readBy?.some(
            (id) => getUserId(id) === String(data.userId)
          );

          if (alreadyRead) return message;

          return {
            ...message,
            readBy: [...(message.readBy || []), data.userId],
          };
        })
      );
    };

    socket.on("newMessage", handleNewMessage);
    socket.on("messageSent", handleMessageSent);
    socket.on("messageEdited", handleMessageEdited);
    socket.on("userTyping", handleUserTyping);
    socket.on("userStoppedTyping", handleUserStoppedTyping);
    socket.on("messagesRead", handleMessagesRead);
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
      socket.off("messageEdited", handleMessageEdited);
      socket.off("userTyping", handleUserTyping);
      socket.off("userStoppedTyping", handleUserStoppedTyping);
      socket.off("messagesRead", handleMessagesRead);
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
  // START EDITING MESSAGE
  const startEditing = (message) => {
    setEditingMessageId(message._id);
    setEditText(message.text);
  };

  // SAVE EDITED MESSAGE
  const saveEditedMessage = () => {
    const socket = getSocket();

    if (!editText.trim() || !editingMessageId || !socket?.connected) {
      return;
    }

    socket.emit("editMessage", {
      messageId: editingMessageId,
      text: editText.trim(),
    });

    setEditingMessageId(null);
    setEditText("");
  };

  // CANCEL EDITING
  const cancelEditing = () => {
    setEditingMessageId(null);
    setEditText("");
  };
  // DELETE MESSAGE
const deleteMessage = async (messageId, deleteType) => {
  try {
    const token = localStorage.getItem("token");

    const response = await axios.delete(
      `http://localhost:5001/api/messages/${messageId}/${deleteType}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (deleteType === "me") {
      // Remove message only from current user's chat
      setMessages((prev) =>
        prev.filter((message) => message._id !== messageId)
      );
    }

    if (deleteType === "everyone") {
      // Update message for current user
      setMessages((prev) =>
        prev.map((message) =>
          message._id === messageId
            ? response.data.data
            : message
        )
      );
    }
  } catch (err) {
    console.error("Delete message error:", err);
    setError(
      err.response?.data?.message || "Could not delete message."
    );
  }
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

              {editingMessageId === message._id ? (
  <div className="edit-message-box">
    <input
      type="text"
      value={editText}
      onChange={(e) => setEditText(e.target.value)}
    />

    <button type="button" onClick={saveEditedMessage}>
      Save
    </button>

    <button type="button" onClick={cancelEditing}>
      Cancel
    </button>
  </div>
) : (
  <>
    <p className="message-text">{message.text}</p>

    {message.isEdited && (
      <small className="edited-label">Edited</small>
    )}

   {/* MESSAGE ACTION TOGGLE */}
<button
  type="button"
  className="message-options-button"
  onClick={() =>
    setActiveMessageId(
      activeMessageId === message._id ? null : message._id
    )
  }
>
  ⋮
</button>

{/* HIDDEN MESSAGE ACTIONS */}
{activeMessageId === message._id && (
  <div className="message-actions">
    {isOwnMessage && !message.isDeleted && (
      <button
        type="button"
        onClick={() => {
          startEditing(message);
          setActiveMessageId(null);
        }}
      >
        Edit
      </button>
    )}

    <button
      type="button"
      onClick={() => {
        deleteMessage(message._id, "me");
        setActiveMessageId(null);
      }}
    >
      Delete for Me
    </button>

    {isOwnMessage && !message.isDeleted && (
      <button
        type="button"
        onClick={() => {
          if (window.confirm("Delete this message for everyone?")) {
            deleteMessage(message._id, "everyone");
          }
          setActiveMessageId(null);
        }}
      >
        Delete for Everyone
      </button>
    )}
  </div>
)}
  </>
)}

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
