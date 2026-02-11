const username = localStorage.getItem("username");
if (!username) window.location.href = "/view/login.html";

$("#me").text(username);

const socket = io();
socket.emit("register", { username });

let currentRoom = null;
let typingTimer = null;

function fmtDate(d) {
  try {
    return new Date(d).toLocaleString();
  } catch {
    return "";
  }
}

function appendMsg($box, who, msg, date) {
  const html = `
    <div class="mb-1">
      <span class="fw-semibold">${who}:</span>
      <span>${$("<div>").text(msg).html()}</span>
      <span class="text-muted small ms-2">${fmtDate(date)}</span>
    </div>
  `;
  $box.append(html);
  $box.scrollTop($box[0].scrollHeight);
}

// load users for private chat
async function loadUsers() {
  const res = await fetch(`/api/users?exclude=${encodeURIComponent(username)}`);
  const data = await res.json();
  const $to = $("#toUser");
  $to.empty();
  (data.data || []).forEach(u => {
    $to.append(`<option value="${u.username}">${u.username}</option>`);
  });
}
loadUsers();

// room join
$("#joinBtn").on("click", async () => {
  const room = $("#roomSelect").val();
  currentRoom = room;
  $("#currentRoom").text(room);

  // clear & load history
  $("#roomMessages").empty();
  const res = await fetch(`/api/rooms/${encodeURIComponent(room)}/messages`);
  const data = await res.json();
  (data.data || []).forEach(m => appendMsg($("#roomMessages"), m.from_user, m.message, m.date_sent));

  socket.emit("joinRoom", { username, room });
});

$("#leaveBtn").on("click", () => {
  if (!currentRoom) return;
  socket.emit("leaveRoom", { username, room: currentRoom });
  $("#currentRoom").text("None");
  currentRoom = null;
});

// send room message
$("#roomMsgForm").on("submit", (e) => {
  e.preventDefault();
  if (!currentRoom) return alert("Join a room first!");
  const message = $("#roomMsgInput").val().trim();
  if (!message) return;
  socket.emit("groupMessage", { from_user: username, room: currentRoom, message });
  $("#roomMsgInput").val("");
});

// receive room messages
socket.on("newGroupMessage", (m) => {
  // only show if I'm in that room
  if (currentRoom && m.room === currentRoom) {
    appendMsg($("#roomMessages"), m.from_user, m.message, m.date_sent);
  }
});

socket.on("systemMessage", (m) => {
  if (currentRoom) {
    appendMsg($("#roomMessages"), "System", m.message, m.date_sent);
  }
});

// private: load history when changing toUser
async function loadPrivateHistory() {
  const to = $("#toUser").val();
  if (!to) return;
  $("#privateMessages").empty();
  const res = await fetch(`/api/private/${encodeURIComponent(username)}/${encodeURIComponent(to)}`);
  const data = await res.json();
  (data.data || []).forEach(m => {
    const who = m.from_user === username ? "Me" : m.from_user;
    appendMsg($("#privateMessages"), who, m.message, m.date_sent);
  });
  $("#typingHint").text("");
}

$("#toUser").on("change", () => {
  loadPrivateHistory();
});
setTimeout(loadPrivateHistory, 300);

// private send
$("#privateMsgForm").on("submit", (e) => {
  e.preventDefault();
  const to_user = $("#toUser").val();
  const message = $("#privateMsgInput").val().trim();
  if (!to_user) return alert("Pick a user!");
  if (!message) return;

  socket.emit("privateMessage", { from_user: username, to_user, message });
  $("#privateMsgInput").val("");
  socket.emit("typingPrivate", { from_user: username, to_user, isTyping: false });
});

// typing indicator (1-to-1)
$("#privateMsgInput").on("input", () => {
  const to_user = $("#toUser").val();
  if (!to_user) return;

  socket.emit("typingPrivate", { from_user: username, to_user, isTyping: true });

  if (typingTimer) clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    socket.emit("typingPrivate", { from_user: username, to_user, isTyping: false });
  }, 800);
});

socket.on("typing", ({ from_user, isTyping }) => {
  const to = $("#toUser").val();
  // only show when the typing user is the currently selected person
  if (from_user && to === from_user) {
    $("#typingHint").text(isTyping ? `${from_user} is typing...` : "");
  }
});

// receive private message (show if current conversation matches)
socket.on("newPrivateMessage", (m) => {
  const to = $("#toUser").val();
  const isThisChat =
    (m.from_user === username && m.to_user === to) ||
    (m.from_user === to && m.to_user === username);

  if (isThisChat) {
    const who = m.from_user === username ? "Me" : m.from_user;
    appendMsg($("#privateMessages"), who, m.message, m.date_sent);
  }
});

// online users list
socket.on("onlineUsers", (users) => {
  $("#onlineUsers").text((users || []).join(", "));
});

// logout
$("#logoutBtn").on("click", () => {
  localStorage.removeItem("username");
  window.location.href = "/view/login.html";
});
