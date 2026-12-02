
import { useState } from "react";
import axios from "axios";
import "./UserSearch.css";

function UserSearch({ onSelectUser }) {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const emojis = ["🌷", "🦋", "🌻", "🐰", "🌙", "🐻", "🌸"];

  const searchUsers = async (e) => {
    e.preventDefault();

    if (!search.trim()) {
      setUsers([]);
      setError("Please enter a username or email.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("token");

      const response = await axios.get(
        "http://localhost:5001/api/users/search",
        {
          params: {
            search: search.trim(),
          },
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUsers(response.data.users || []);

      if (!response.data.users?.length) {
        setError("No users found.");
      }
    } catch (err) {
      console.error("User search failed:", err);
      setError(
        err.response?.data?.message || "Could not search users."
      );
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="user-search">

      <h2>Find People 🌸</h2>

      <form onSubmit={searchUsers} className="user-search-form">
        <input
          type="text"
          placeholder="Search username or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <button type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {error && (
        <p className="search-message">{error}</p>
      )}

      <div className="user-results">
        {users.map((user, index) => (
          <div className="user-result" key={user._id}>

            <div className="user-avatar">
              {emojis[index % emojis.length]}
            </div>

            <div className="user-details">
              <h3>{user.username}</h3>
              <p>{user.email}</p>
            </div>

            <button
              className="start-chat-button"
              onClick={() => onSelectUser?.(user)}
            >
              Chat
            </button>

          </div>
        ))}
      </div>

    </div>
  );
}

export default UserSearch;
