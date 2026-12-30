import { useState } from "react";
import api from "../api";
import { avatarUrl } from "../pages/Profile";

const initials = (name) => {
  const words = name.replace(" (Deleted)", "").trim().split(/[\s._-]+/).filter(Boolean);
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] || "?").slice(0, 2).toUpperCase();
};

const EMPTY = { chats: "No friends yet", users: "No new users", requests: "No requests" };

export default function UserList({ users, selected, onSelect, onlineIds, unread, onChanged }) {
  const [tab, setTab] = useState("chats");
  const [menuId, setMenuId] = useState(null);

  const friends = users.filter((u) => u.friendStatus === "friends");
  const others = users.filter((u) => ["none", "blocked"].includes(u.friendStatus) && !u.isDeleted);
  const received = users.filter((u) => u.friendStatus === "received" && !u.isDeleted);
  const sent = users.filter((u) => u.friendStatus === "sent" && !u.isDeleted);

  const tabs = [
    { key: "chats", label: "Chats" },
    { key: "users", label: "Users" },
    { key: "requests", label: received.length ? `Requests (${received.length})` : "Requests" },
  ];

  const act = async (e, method, url, confirmText) => {
    e.stopPropagation();
    if (confirmText && !window.confirm(confirmText)) return;
    setMenuId(null);
    try {
      await api[method](url);
    } catch (err) {
      alert(err.response?.data?.message || "Something went wrong");
    }
    onChanged();
  };

  const renderUser = (u) => (
    <div key={u.id} style={{ position: "relative", borderBottom: "1px solid #f5f5f5" }}>
      <div
        className={`user-item ${selected?.id === u.id ? "active" : ""}`}
        onClick={() => u.friendStatus === "friends" && onSelect(u)}
      >
        <div className="avatar-wrap">
          <div className="avatar" style={u.isDeleted ? { background: "#999" } : undefined}>
            {u.avatar && !u.isDeleted ? (
              <img
                src={avatarUrl(u.avatar)}
                alt={u.username}
                style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover", position: "absolute" }}
              />
            ) : (
              initials(u.username)
            )}
          </div>
          {!u.isDeleted && <span className={`dot ${onlineIds.includes(u.id) ? "on" : ""}`} />}
        </div>

        <span
          className="uname"
          title={u.username}
          style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textTransform: "capitalize" }}
        >
          {u.username}
        </span>

        {unread[u.id] > 0 && <span className="badge">{unread[u.id]}</span>}

        {u.friendStatus === "none" && (
          <span style={{ display: "flex", gap: 4 }}>
            <button onClick={(e) => act(e, "post", `/users/${u.id}/request`)}>Add</button>
            <button onClick={(e) => act(e, "post", `/users/${u.id}/block`, `Block ${u.username}?`)}>
              Block
            </button>
          </span>
        )}

        {u.friendStatus === "sent" && (
          <button onClick={(e) => act(e, "delete", `/users/${u.id}/request`)}>Cancel</button>
        )}

        {u.friendStatus === "received" && (
          <span style={{ display: "flex", gap: 4 }}>
            <button title="Accept" onClick={(e) => act(e, "post", `/users/${u.id}/accept`)}>✓</button>
            <button title="Reject" onClick={(e) => act(e, "delete", `/users/${u.id}/request`)}>✕</button>
          </span>
        )}

        {u.friendStatus === "blocked" && (
          <button onClick={(e) => act(e, "delete", `/users/${u.id}/block`)}>Unblock</button>
        )}

        {u.friendStatus === "friends" && (
          <button
            title="Options"
            onClick={(e) => {
              e.stopPropagation();
              setMenuId(menuId === u.id ? null : u.id);
            }}
          >
            ⋮
          </button>
        )}
      </div>

      {menuId === u.id && u.friendStatus === "friends" && (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, padding: "4px 12px" }}>
          <button onClick={(e) => act(e, "delete", `/users/${u.id}/friend`, `Unfriend ${u.username}?`)}>
            Unfriend
          </button>
          <button onClick={(e) => act(e, "post", `/users/${u.id}/block`, `Block ${u.username}?`)}>
            Block
          </button>
        </div>
      )}
    </div>
  );

  const heading = (text) => (
    <p style={{ margin: "8px 12px", fontSize: 12, color: "#888", fontWeight: 600 }}>{text}</p>
  );

  const list = tab === "chats" ? friends : others;
  const isEmpty = tab === "requests" ? !received.length && !sent.length : !list.length;

  return (
    <div className="user-list">
      <div style={{ display: "flex", gap: 4, padding: 8 }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{ flex: 1, whiteSpace: "nowrap", fontSize: 12, opacity: tab === t.key ? 1 : 0.5 }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isEmpty && <p className="empty">{EMPTY[tab]}</p>}

      {tab === "requests" ? (
        <>
          {received.length > 0 && heading("Received")}
          {received.map(renderUser)}
          {sent.length > 0 && heading("Sent")}
          {sent.map(renderUser)}
        </>
      ) : (
        list.map(renderUser)
      )}
    </div>
  );
}