
import { useEffect, useState, useCallback } from "react";
import axios from "axios";

import LoginPage from "./LoginPage";
import ChatPage from "./ChatPage";
import UserSearch from "./UserSearch";
import createSocket, { getSocket } from "./socket";

import "./App.css";

// FORMAT LAST SEEN TIME
const formatLastSeen = (lastSeen) => {
  if (!lastSeen) return "Last seen unavailable";

  const time = new Date(lastSeen);

  if (Number.isNaN(time.getTime())) {
    return "Last seen unavailable";
  }

  const now = new Date();
  const seconds = Math.max(0, Math.floor((now - time) / 1000));

  if (seconds < 60) return "Last seen just now";

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `Last seen ${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `Last seen ${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  return `Last seen ${time.toLocaleDateString()}`;
};

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(localStorage.getItem("token"))
  );

  const [socketReady, setSocketReady] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);

  const currentUser = JSON.parse(
    localStorage.getItem("user") || "{}"
  );

  const currentUserId = String(
    currentUser.id || currentUser._id || ""
  );

  // FETCH CONVERSATIONS
  const fetchConversations = useCallback(async () => {
    try {
      const token = localStorage.getItem("token");

      const response = await axios.get(
        "http://localhost:5001/api/conversations",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log(
        "LAST SEEN DATA:",
        response.data.conversations.map((conversation) =>
          conversation.members.map((member) => ({
            username: member.username,
            lastSeen: member.lastSeen,
          }))
        )
      );

      setConversations(response.data.conversations || []);
    } catch (error) {
      console.error("Failed to fetch conversations:", error);
    }
  }, []);

  // CONNECT SOCKET
  useEffect(() => {
    if (!isLoggedIn) return;

    const token = localStorage.getItem("token");
    if (!token) return;

    const socket = createSocket(token);

    const handleConnect = () => {
      console.log("Socket connected:", socket.id);
      setSocketReady(true);
    };

    const handleConnectError = (error) => {
      console.error("Socket connection failed:", error.message);
      setSocketReady(false);
    };

    // HANDLE ONLINE/OFFLINE CHANGES
    const handleUserStatus = (data) => {
      console.log("USER STATUS CHANGED:", data);

      setOnlineUsers((previous) => {
        const userId = String(data.userId);

        if (data.status === "online") {
          return previous.includes(userId)
            ? previous
            : [...previous, userId];
        }

        return previous.filter((id) => id !== userId);
      });

      // REFRESH LAST SEEN DATA
      fetchConversations();
    };

    // RECEIVE CURRENT ONLINE USERS
    const handleOnlineUsers = (users) => {
      console.log("RECEIVED ONLINE USERS:", users);
      setOnlineUsers(users.map(String));
    };

    // REGISTER SOCKET LISTENERS
    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("userStatusChanged", handleUserStatus);
    socket.on("onlineUsers", handleOnlineUsers);

    if (socket.connected) {
      setSocketReady(true);
    }

    // CLEANUP
    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("userStatusChanged", handleUserStatus);
      socket.off("onlineUsers", handleOnlineUsers);
    };
  }, [isLoggedIn, fetchConversations]);

  // LOAD CONVERSATIONS
  useEffect(() => {
    if (socketReady) {
      fetchConversations();
    }
  }, [socketReady, fetchConversations]);

  // LISTEN FOR SIDEBAR UPDATES
  useEffect(() => {
    if (!socketReady) return;

    const activeSocket = getSocket();
    if (!activeSocket) return;

    const handleConversationUpdate = () => {
      fetchConversations();
    };

    activeSocket.on("conversationUpdated", handleConversationUpdate);

    return () => {
      activeSocket.off("conversationUpdated", handleConversationUpdate);
    };
  }, [socketReady, fetchConversations]);

  // OPEN CONVERSATION FROM SEARCH
  const handleSelectUser = async (user) => {
    try {
      const token = localStorage.getItem("token");

      await axios.post(
        "http://localhost:5001/api/conversations",
        { receiverId: user._id },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setSelectedUser(user);
      await fetchConversations();
    } catch (error) {
      console.error("Could not open conversation:", error);
    }
  };

  // OPEN CONVERSATION FROM SIDEBAR
  const handleSelectConversation = (conversation) => {
    const otherUser = conversation.members.find(
      (member) => String(member._id) !== currentUserId
    );

    if (otherUser) {
      setSelectedUser(otherUser);
    }
  };

  // LOGIN SCREEN
  if (!isLoggedIn) {
    return <LoginPage onLogin={() => setIsLoggedIn(true)} />;
  }

  // CONNECTION SCREEN
  if (!socketReady) {
    return <h2>Connecting to Echo Chat...</h2>;
  }

  return (
    <div className="app-container">
      <aside className="chat-sidebar">
        <div className="sidebar-heading">
          <h2>Echo Chat 🌸</h2>
          <p>Stay connected</p>
        </div>

        <UserSearch onSelectUser={handleSelectUser} />

        <div className="conversation-section">
          <h3>Messages</h3>

          {conversations.length === 0 ? (
            <p className="empty-conversations">
              No conversations yet.
            </p>
          ) : (
            conversations.map((conversation) => {
              const otherUser = conversation.members.find(
                (member) => String(member._id) !== currentUserId
              );

              if (!otherUser) return null;

              const isActive =
                selectedUser?._id === otherUser._id;

              const isOnline = onlineUsers.includes(
                String(otherUser._id)
              );

              const lastMessage = conversation.lastMessage;

              return (
                <div
                  key={conversation._id}
                  className={`conversation-item ${
                    isActive ? "active-conversation" : ""
                  }`}
                  onClick={() =>
                    handleSelectConversation(conversation)
                  }
                >
                  <div className="conversation-avatar">
                    {otherUser.username?.charAt(0).toUpperCase()}
                  </div>

                  <div className="conversation-details">
                    <strong>{otherUser.username}</strong>

                    <p>
                      {isOnline
                        ? "🟢 Online"
                        : `⚫ ${formatLastSeen(otherUser.lastSeen)}`}
                    </p>

                    <p>
                      {lastMessage
                        ? `${
                            String(
                              lastMessage.sender?._id ||
                                lastMessage.sender
                            ) === currentUserId
                              ? "You: "
                              : ""
                          }${lastMessage.text}`
                        : "Start a conversation"}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      <main className="chat-main">
        {selectedUser ? (
          <ChatPage selectedUser={selectedUser} />
        ) : (
          <div className="welcome-screen">
            <h1>Welcome to Echo Chat 💬</h1>
            <p>
              Select a conversation or search for someone to chat with.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
