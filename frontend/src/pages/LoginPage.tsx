import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import api from "../services/api";

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo =
    (location.state as { from?: string } | null)?.from || "/";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const response = await api.post("/login", {
        username,
        password,
      });

      if (response.data.error) {
        setMessage(response.data.error);
        return;
      }

      localStorage.setItem("access_token", response.data.access_token);
      localStorage.setItem("username", response.data.username);
      localStorage.setItem("name", response.data.name);
      localStorage.setItem("user_id", response.data.user_id.toString());
      localStorage.setItem("is_admin", String(Boolean(response.data.is_admin)));

      navigate(redirectTo, { replace: true });
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.data?.detail) {
        setMessage(error.response.data.detail);
      } else {
        setMessage("Server Error");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <form
        onSubmit={login}
        className="w-full max-w-md bg-white rounded-xl shadow-lg border border-gray-200 p-8"
      >
        <h1 className="text-3xl font-bold text-gray-900 text-center mb-8">
          RunBox Login
        </h1>

        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          className="w-full p-3 mb-4 rounded-lg bg-slate-800 text-white border border-slate-700"
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="w-full p-3 mb-6 rounded-lg bg-slate-800 text-white border border-slate-700"
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white py-3 rounded-lg transition"
        >
          {loading ? "Logging in..." : "Login"}
        </button>

        {message && <p className="text-center text-red-500 mt-4">{message}</p>}

        <div className="flex justify-between mt-6 text-sm">
          <Link
            to="/register"
            className="text-gray-600 hover:text-gray-900 hover:underline"
          >
            Create Account
          </Link>

          <Link
            to="/forgot-password"
            className="text-gray-600 hover:text-gray-900 hover:underline"
          >
            Forgot Password?
          </Link>
        </div>
      </form>
    </div>
  );
}

export default Login;
