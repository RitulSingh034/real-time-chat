
import { io } from "socket.io-client";

let socket = null;

export const createSocket = (token) => {
  // Reuse an existing connection if it is already connected
  if (socket?.connected) {
    return socket;
  }

  // Disconnect an old inactive socket before creating another
  if (socket) {
    socket.disconnect();
  }

  socket = io("http://localhost:5001", {
    auth: {
      token,
    },
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });

  return socket;
};

export const getSocket = () => socket;

export default createSocket;
