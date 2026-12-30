import { useState } from "react";
import api from "../api";
import { avatarUrl as fileUrl } from "../pages/Profile";

const TYPES = ["image/png", "image/jpeg", "image/gif", "image/svg+xml", "video/mp4"];

export function MediaButton({ receiverId }) {
  const [loading, setLoading] = useState(false);

  const send = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!TYPES.includes(file.type)) return alert("Only PNG, JPG, GIF, SVG or MP4 allowed");
    if (file.size > 10 * 1024 * 1024) return alert("File must be 10 MB or smaller");

    const form = new FormData();
    form.append("file", file);
    setLoading(true);
    try {
      await api.post(`/media/${receiverId}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    } catch (err) {
      alert(err.response?.data?.message || "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <label style={{ cursor: "pointer", padding: "0 8px", alignSelf: "center" }}>
      {loading ? "⏳" : "📎"}
      <input type="file" hidden accept={TYPES.join(",")} onChange={send} disabled={loading} />
    </label>
  );
}

export function MessageMedia({ msg }) {
  if (!msg.mediaUrl) return null;
  const src = fileUrl(msg.mediaUrl);
  const style = { maxWidth: 240, maxHeight: 280, borderRadius: 8, display: "block" };

  return msg.mediaType === "video/mp4" ? (
    <video src={src} controls style={style} />
  ) : (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt="attachment" style={style} />
    </a>
  );
}