require("dotenv").config();
const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const authRoutes = require("./routes/auth");
const User = require("./models/User");
const GroupMessage = require("./models/GroupMessage");
const PrivateMessage = require("./models/PrivateMessage");

const app = express();
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;

app.use(cors());
app.use(express.json());

// static
app.use("/public", express.static(path.join(__dirname, "public")));

// pages
app.get("/", (req, res) => res.redirect("/view/login.html"));
app.use("/view", express.static(path.join(__dirname, "view")));

// api
app.use("/api", authRoutes);

// list users (for private chat dropdown)
app.get("/api/users", async (req, res) => {
  const { exclude } = req.query;
  const q = exclude ? { username: { $ne: exclude } } : {};
  const users = await User.find(q).select("username firstname lastname createon").sort({ username: 1 });
  res.json({ status: "success", data: users });
});

// room history
app.get("/api/rooms/:room/messages", async (req, res) => {
  const { room } = req.params;
  const msgs = await GroupMessage.find({ room }).sort({ date_sent: 1 }).limit(100);
  res.json({ status: "success", data: msgs });
});

// private history (between two users)
app.get("/api/private/:a/:b", async (req, res) => {
  const { a, b } = req.params;
  const msgs = await PrivateMessage.find({
    $or: [
      { from_user: a, to_user: b },
      { from_user: b, to_user: a }
    ]
  })
    .sort({ date_sent: 1 })
    .limit(100);

  res.json({ status: "success", data: msgs });
});

// socket: online map
const userToSocket = new Map();   // username -> socketId
const socketToUser = new Map();   // socketId -> username

io.on("connection", (socket) => {
  // register user when chat page connects
  socket.on("register", ({ username }) => {
    if (!username) return;
    userToSocket.set(username, socket.id);
    socketToUser.set(socket.id, username);
    io.emit("onlineUsers", Array.from(userToSocket.keys()));
  });

  socket.on("joinRoom", async ({ username, room }) => {
    if (!username || !room) return;

    // leave previous room tracked on socket
    if (socket.data.room) {
      socket.leave(socket.data.room);
    }

    socket.join(room);
    socket.data.room = room;

    io.to(room).emit("systemMessage", { message: `${username} joined ${room}`, date_sent: new Date() });
  });

  socket.on("leaveRoom", ({ username, room }) => {
    const current = socket.data.room;
    const r = room || current;
    if (!r) return;

    socket.leave(r);
    socket.data.room = null;
    io.to(r).emit("systemMessage", { message: `${username} left ${r}`, date_sent: new Date() });
  });

  // group message + store in MongoDB
  socket.on("groupMessage", async ({ from_user, room, message }) => {
    try {
      if (!from_user || !room || !message) return;
      const saved = await GroupMessage.create({
        from_user,
        room,
        message,
        date_sent: new Date()
      });
      io.to(room).emit("newGroupMessage", saved);
    } catch (e) {
      // ignore
    }
  });

  // private message + store in MongoDB
  socket.on("privateMessage", async ({ from_user, to_user, message }) => {
    try {
      if (!from_user || !to_user || !message) return;

      const saved = await PrivateMessage.create({
        from_user,
        to_user,
        message,
        date_sent: new Date()
      });

      const toSocketId = userToSocket.get(to_user);
      const fromSocketId = userToSocket.get(from_user);

      // send to both sides if online
      if (toSocketId) io.to(toSocketId).emit("newPrivateMessage", saved);
      if (fromSocketId) io.to(fromSocketId).emit("newPrivateMessage", saved);
    } catch (e) {
      // ignore
    }
  });

  // typing indicator (1-to-1)
  socket.on("typingPrivate", ({ from_user, to_user, isTyping }) => {
    const toSocketId = userToSocket.get(to_user);
    if (!toSocketId) return;
    io.to(toSocketId).emit("typing", { from_user, isTyping: !!isTyping });
  });

  socket.on("disconnect", () => {
    const u = socketToUser.get(socket.id);
    if (u) {
      userToSocket.delete(u);
      socketToUser.delete(socket.id);
      io.emit("onlineUsers", Array.from(userToSocket.keys()));
    }
  });
});

// db + start
(async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("MongoDB connected");
    server.listen(PORT, () => console.log(`Server running: http://localhost:${PORT}`));
  } catch (e) {
    console.error("MongoDB connect failed:", e.message);
    process.exit(1);
  }
})();
