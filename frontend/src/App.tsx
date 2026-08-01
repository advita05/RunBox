import { BrowserRouter, Routes, Route } from "react-router-dom";
import Problems from "./pages/ProblemsPage";
import Problem from "./pages/Problem";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Problems />} />
        <Route path="/problem/:id" element={<Problem />} />

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
