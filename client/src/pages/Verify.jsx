import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../context/AuthContext";

export default function Verify() {
  const { state } = useLocation();
  const email = state?.email;
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  if (!email) return <Navigate to="/register" />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/verify-email", { email, otp });
      login(data.token, data.user);
      navigate("/chat");
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setInfo("");
    try {
      await api.post("/auth/resend-otp", { email });
      setInfo("New code sent");
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong");
    }
  };

  return (
    <div className="auth-wrap">
      <form className="card" onSubmit={handleSubmit}>
        <h2>Verify email</h2>
        <p className="muted" style={{ textAlign: "left", marginTop: 0 }}>
          6-digit code sent to <b>{email}</b>
        </p>
        {error && <div className="error">{error}</div>}
        {info && <div className="info">{info}</div>}
        <input
          placeholder="Enter OTP"
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
        />
        <button disabled={loading}>{loading ? "Verifying..." : "Verify"}</button>
        <button type="button" className="link-btn" onClick={handleResend}>
          Resend code
        </button>
      </form>
    </div>
  );
}