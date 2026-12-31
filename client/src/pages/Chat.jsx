import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api";
import { createSocket } from "../socket";
import UserList from "../components/UserList";
import ChatWindow from "../components/ChatWindow";
import VideoCall from "../components/VideoCall";

export default function Chat() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [socket, setSocket] = useState(null);
  const callRef = useRef(null);
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState({});
  const [onlineIds, setOnlineIds] = useState([]);
  const [typing, setTyping] = useState({}); // { userId: true/false }
  const [menuOpen, setMenuOpen] = useState(false);

  const socketRef = useRef(null);
  const selectedRef = useRef(null);
  const typingTimers = useRef({});

  const loadUsers = () => api.get("/users").then(({ data }) => setUsers(data.users));

  // 1. users list + unread counts
  useEffect(() => {
    loadUsers();
    api.get("/messages/unread/counts").then(({ data }) => setUnread(data.counts));
  }, []);

  // 2. socket
  useEffect(() => {
    const socket = createSocket(localStorage.getItem("token"));
    socketRef.current = socket;
    setSocket(socket); // add this line
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (err) => console.log("Socket error:", err.message));

    // friend request send / accept / reject
    socket.on("friend_update", loadUsers);

    // online / offline
    socket.on("online_users", (ids) => setOnlineIds(ids));
    socket.on("user_online", (id) => setOnlineIds((prev) => (prev.includes(id) ? prev : [...prev, id])));
    socket.on("user_offline", (id) => setOnlineIds((prev) => prev.filter((x) => x !== id)));

    // typing
    socket.on("typing", ({ senderId, isTyping }) => {
      setTyping((prev) => ({ ...prev, [senderId]: isTyping }));

      // safety: 3 sec baad khud hata do (agar "false" event miss ho jaye)
      clearTimeout(typingTimers.current[senderId]);
      if (isTyping) {
        typingTimers.current[senderId] = setTimeout(() => {
          setTyping((prev) => ({ ...prev, [senderId]: false }));
        }, 3000);
      }
    });

    // new message
    socket.on("new_message", (msg) => {
      const fromMe = msg.senderId === user.id; // mere dusre tab se bheja gaya
      const otherId = fromMe ? msg.receiverId : msg.senderId;
      const current = selectedRef.current;

      if (!fromMe) setTyping((prev) => ({ ...prev, [msg.senderId]: false }));

      if (current && current.id === otherId) {
        // yehi conversation khuli hai
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (!fromMe) socket.emit("mark_read", { userId: otherId });
      } else if (!fromMe) {
        // koi aur conversation khuli hai -> unread badge
        setUnread((prev) => ({ ...prev, [msg.senderId]: (prev[msg.senderId] || 0) + 1 }));
      }
    });

    return () => socket.disconnect();
  }, []);

useEffect(() => {
  if (!selectedRef.current) return;
  const u = users.find((x) => x.id === selectedRef.current.id);
  if (u?.friendStatus !== "friends") {
    selectedRef.current = null;
    setSelected(null);
    setMessages([]);
  }
}, [users]);

  // 3. user select
  const selectUser = async (u) => {
    setSelected(u);
    selectedRef.current = u;
    setMessages([]);
    setUnread((prev) => {
      const next = { ...prev };
      delete next[u.id];
      return next;
    });

    try {
      const { data } = await api.get(`/messages/${u.id}`); // server read mark bhi karta hai
      if (selectedRef.current?.id === u.id) setMessages(data.messages);
    } catch (err) {
      console.log(err);
    }
  };

  // 4. send
  const sendMessage = (content) => {
    socketRef.current.emit("send_message", { receiverId: selected.id, content }, (res) => {
      if (res.ok) setMessages((prev) => [...prev, res.message]);
      else {
        alert(res.message);
        loadUsers();
      }
    });
  };

  const sendTyping = (isTyping) => {
    socketRef.current?.emit("typing", { receiverId: selected.id, isTyping });
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // list refresh hone par open chat ka latest data (jaise isDeleted)
  const activeUser = users.find((u) => u.id === selected?.id) || selected;

  return (
    <div className="chat-layout">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div onClick={() => navigate("/profile")} style={{ cursor: "pointer" }} style={{ textTransform: "capitalize" }}>
            <b>{user.username}</b>
            <div className={`status ${connected ? "on" : "off"}`}>
              {connected ? "Connected" : "Connecting..."}
            </div>
          </div>
          <div style={{ position: "relative" }}>
            <button onClick={() => setMenuOpen((v) => !v)}>⋮</button>
            {menuOpen && (
              <div style={{ position: "absolute", right: 0, top: "110%", zIndex: 10, display: "grid", gap: 4, padding: 8, background: "#fff", border: "1px solid #ddd", borderRadius: 6, width: 160 }}>
                <button onClick={() => navigate("/profile")}>Edit Profile</button>
                <button onClick={() => navigate("/profile#delete")}>Delete Account</button>
                <button onClick={handleLogout}>Logout</button>
              </div>
            )}
          </div>
        </div>
        <UserList
          users={users}
          selected={selected}
          onSelect={selectUser}
          onlineIds={onlineIds}
          unread={unread}
          onChanged={loadUsers}
        />
      </aside>

      <main className="chat-main" style={{ position: "relative" }}>
        {activeUser?.friendStatus === "friends" && (
          <button
            onClick={() => callRef.current.startCall(activeUser.id)}
            disabled={!connected || !onlineIds.includes(activeUser.id)}
            style={{ position: "absolute", top: 12, right: 12, zIndex: 5 }}
          >
            📹 Video call
          </button>
        )}

        <ChatWindow
          me={user}
          selected={activeUser}
          messages={messages}
          onSend={sendMessage}
          onTyping={sendTyping}
          isOnline={selected ? onlineIds.includes(selected.id) : false}
          isTyping={selected ? !!typing[selected.id] : false}
        />
      </main>
      <VideoCall ref={callRef} socket={socket} />
    </div>
  );
}