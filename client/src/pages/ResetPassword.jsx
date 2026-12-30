import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import api from "../api";

export default function ResetPassword() {
  const { state } = useLocation();
  const email = state?.email;
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  if (!email) return <Navigate to="/forgot-password" />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { email, otp, newPassword });
      navigate("/login");
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="card" onSubmit={handleSubmit}>
        <h2>Reset password</h2>
        <p className="muted" style={{ textAlign: "left", marginTop: 0 }}>
          Code sent to <b>{email}</b>
        </p>
        {error && <div className="error">{error}</div>}
        <input placeholder="Enter OTP" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} />
        <input type="password" placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <button disabled={loading}>{loading ? "Updating..." : "Reset password"}</button>
      </form>
    </div>
  );
}