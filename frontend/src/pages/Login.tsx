import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";

function Login() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const login = async () => {
    try {
      const response = await api.post("/login", {
        username,
        password,
      });

      if (response.data.error) {
        setMessage(response.data.error);
        return;
      }

      localStorage.setItem("username", response.data.username);
      localStorage.setItem("name", response.data.name);
      localStorage.setItem("user_id", response.data.user_id.toString());

      navigate("/");
    } catch (error) {
      console.error(error);
      setMessage("Server Error");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-full max-w-md bg-white rounded-xl shadow-lg border border-gray-200 p-8">
        <h1 className="text-3xl font-bold text-gray-900 text-center mb-8">
          RunBox Login
        </h1>

        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full p-3 mb-4 rounded-lg bg-slate-800 text-white border border-slate-700"
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full p-3 mb-6 rounded-lg bg-slate-800 text-white border border-slate-700"
        />

        <button
          onClick={login}
          className="w-full bg-gray-900 hover:bg-gray-800 text-white py-3 rounded-lg transition"
        >
          Login
        </button>

        {message && <p className="text-center text-red-400 mt-4">{message}</p>}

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
      </div>
    </div>
  );
}

export default Login;
