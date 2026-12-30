import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api";

export const avatarUrl = (path) =>
  path ? new URL(path, new URL(api.defaults.baseURL, window.location.origin)).href : "";

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(avatarUrl(user.avatar));
  const [password, setPassword] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const { data } = await api.patch("/auth/me", new FormData(e.target), {
        headers: { "Content-Type": "multipart/form-data" },
      });
      updateUser(data.user);
      setMessage("Profile updated");
    } catch (err) {
      setMessage(err.response?.data?.message || "Update failed");
    } finally {
      setLoading(false);
    }
  };

    const deleteAccount = async () => {
    setDeleteError("");
    if (!password) return setDeleteError("Enter your password to delete the account");
    if (!window.confirm("Delete your account?")) return;

    try {
        await api.delete("/auth/me", { data: { password } });
        logout();
        navigate("/login");
    } catch (err) {
        const msg = err.response?.data?.message;
        setDeleteError(msg === "Wrong password" ? "Wrong password entered" : msg || "Delete failed");
    }
};

  return (
    <div className="card profile-card" style={{ maxWidth: 560, margin: "40px auto", display: "grid", gap: 12 }}>
      <Link to="/chat">← Back to chat</Link>
      <h2>Edit Profile</h2>
      {message && <p>{message}</p>}

      <form onSubmit={save} style={{ display: "grid", gap: 10 }}>
        {preview && (
          <img src={preview} alt="" width="90" height="90" style={{ borderRadius: "50%", objectFit: "cover" }}  className="profile-avatar"/>
        )}
        <input
          type="file"
          name="avatar"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => e.target.files[0] && setPreview(URL.createObjectURL(e.target.files[0]))}
        />
        <input name="username" defaultValue={user.username} placeholder="Username" required />
        <input name="phoneNumber" defaultValue={user.phoneNumber || ""} placeholder="Phone number" />
        <input value={user.email} disabled />
        <button disabled={loading}>{loading ? "Saving..." : "Save"}</button>
      </form>

      <hr />
      <h3 id="delete" className="delete-btn">
        Delete Account
      </h3>
        <input
        type="password"
        placeholder="Your password"
        value={password}
        onChange={(e) => {
            setPassword(e.target.value);
            setDeleteError("");
        }}
        />
        <button onClick={deleteAccount} style={{ color: "#fff", backgroundColor: "red" }}>
        Delete Account
        </button>
        {deleteError && (
        <p style={{ color: "red", margin: 0, textAlign: "center" }}>{deleteError}</p>
        )}
    </div>
  );
}