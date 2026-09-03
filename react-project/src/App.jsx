import { useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";

import Sidebar from "./components/layout/Sidebar";
import Dashboard from "./pages/Dashboard";
import Reader from "./pages/Reader";
import History from "./pages/History";
import Login from "./pages/Login";
import Profile from "./pages/profile";
import {
  clearSession,
  getSession,
  startSession,
} from "./services/auth";

function App() {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => getSession());
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  const handleLogin = ({ onboarding, profile }) => {
    if (onboarding) {
      setSession({ onboarding: true });
      navigate("/profile", { replace: true });
      return { success: true };
    }

    const authenticatedSession = startSession(profile);
    setSession(authenticatedSession);
    // Flag lives in App state (not router state) so it survives the session/route transition intact.
    setJustLoggedIn(true);
    navigate("/dashboard", { replace: true });

    return { success: true };
  };

  const handleLogout = async () => {
    await clearSession();
    setSession(null);
    navigate("/login", { replace: true });
  };

  const renderContent = () => {
    if (!session) {
      return (
        <Routes>
          <Route path="/login" element={<Login onLogin={handleLogin} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      );
    }

    if (session.onboarding) {
      return (
        <Routes>
          <Route
            path="/profile"
            element={
              <Profile onComplete={handleLogin} onCancel={handleLogout} />
            }
          />
          <Route path="*" element={<Navigate to="/profile" replace />} />
        </Routes>
      );
    }

    const user = session.user;

    return (
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 md:flex-row">
        <Sidebar onLogout={handleLogout} user={user} />

        <main className="flex-1 md:pl-28">
          <Routes>
            <Route
              path="/dashboard"
              element={
                <Dashboard
                  user={user}
                  justLoggedIn={justLoggedIn}
                  onGreeted={() => setJustLoggedIn(false)}
                />
              }
            />
            <Route path="/reader" element={<Reader />} />
            <Route path="/history" element={<History />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    );
  };

  return renderContent();
}

export default App;