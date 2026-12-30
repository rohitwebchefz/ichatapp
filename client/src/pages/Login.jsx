import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const doLogin = async (restore = false) => {
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { ...form, restore });
      login(data.token, data.user);
      navigate("/chat");
    } catch (err) {
      const data = err.response?.data;

      if (data?.needsVerification) {
        navigate("/verify", { state: { email: data.email } });
        return;
      }

      // deleted account -> confirm karke restore
      if (data?.canRestore && window.confirm(data.message)) {
        await doLogin(true);
        return;
      }

      setError(data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    doLogin();
  };

  return (
    <div className="auth-wrap">
      <form className="card" onSubmit={handleSubmit}>
        <h2>Login</h2>
        {error && <div className="error">{error}</div>}
        <input name="email" type="email" placeholder="Email" value={form.email} onChange={handleChange} />
        <input name="password" type="password" placeholder="Password" value={form.password} onChange={handleChange} />
        <button disabled={loading}>{loading ? "Please wait..." : "Login"}</button>
        <p className="muted">
          <Link to="/forgot-password">Forgot password?</Link>
        </p>
        <p className="muted">
          New here? <Link to="/register">Create account</Link>
        </p>
      </form>
    </div>
  );
}