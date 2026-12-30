import { useEffect, useRef, useState } from "react";
import { MediaButton, MessageMedia } from "./Media";

export default function ChatWindow({ me, selected, messages, onSend, onTyping, isOnline, isTyping }) {
  const [text, setText] = useState("");
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);

  const scrollToBottom = () => bottomRef.current?.scrollIntoView({ behavior: "smooth" });

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  if (!selected) {
    return <div className="chat-empty">Select a user to start chatting</div>;
  }

  const handleChange = (e) => {
    setText(e.target.value);

    // typing start hua to ek baar "true" bhejo, ruk jaye to 1.5s baad "false"
    if (!typingTimer.current) onTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingTimer.current = null;
      onTyping(false);
    }, 1500);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const content = text.trim();
    if (!content) return;

    clearTimeout(typingTimer.current);
    typingTimer.current = null;
    onTyping(false);

    onSend(content);
    setText("");
  };

  return (
    <div className="chat-window">
      <div className="chat-header">
        <div style={{ textTransform: "capitalize" }}>{selected.username}</div>
        <div className={`header-status ${isTyping || isOnline ? "on" : ""}`}>
          {isTyping ? "typing..." : isOnline ? "online" : "offline"}
        </div>
      </div>

{/* comment */}
      {/* image/video load hone ke baad bhi neeche scroll ho */}
      <div className="messages" onLoadCapture={scrollToBottom} onLoadedMetadataCapture={scrollToBottom}>
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.senderId === me.id ? "mine" : "theirs"}`}>
            <MessageMedia msg={m} />
            {m.content}
            <span className="time">
              {/* {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} */}
            </span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {selected.isDeleted ? (
        <p style={{ textAlign: "center", padding: 16, color: "#888" }}>
          This user has deleted their account. You can't send messages.
        </p>
      ) : (
        <form className="chat-input" onSubmit={handleSubmit}>
          <MediaButton receiverId={selected.id} />
          <input placeholder="Type a message..." value={text} onChange={handleChange} />
          <button>Send</button>
        </form>
      )}
    </div>
  );
}