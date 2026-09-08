import { useState, useEffect } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";

import Sidebar from "./components/layout/Sidebar";
import Dashboard from "./pages/Dashboard";
import Reader from "./pages/Reader";
import History from "./pages/History";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Profile from "./pages/profile";
import {
  clearSession,
  getSession,
  startSession,
} from "./services/auth";
import { firebaseAuth } from "./config/firebase";

function App() {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  // SECURITY FIX: Wait for Firebase auth to initialize before restoring session
  // On page refresh, sessionStorage is cleared but Firebase auth persists in IndexedDB
  // We must wait for Firebase to load before calling getSession()
  useEffect(() => {
    const unsubscribe = firebaseAuth.onAuthStateChanged(() => {
      // Firebase has finished initializing — now safe to restore session
      const restoredSession = getSession();
      setSession(restoredSession);
      setIsAuthReady(true);
    });

    return unsubscribe;
  }, []);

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

  const handleSignup = ({ onboarding }) => {
    if (onboarding) {
      setSession({ onboarding: true });
      navigate("/profile", { replace: true });
      return { success: true };
    }
  };

  const handleLogout = async () => {
    await clearSession();
    setSession(null);
    navigate("/login", { replace: true });
  };

  const renderContent = () => {
    // SECURITY FIX: Show loading state while Firebase auth initializes
    // This prevents flashing "logged out" state during page refresh
    if (!isAuthReady) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="text-center">
            <div className="mb-4 inline-flex size-12 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900"></div>
            <p className="text-sm font-medium text-slate-600">Loading...</p>
          </div>
        </div>
      );
    }

    if (!session) {
      return (
        <Routes>
          <Route path="/login" element={<Login onLogin={handleLogin} />} />
          <Route path="/signup" element={<Signup onSignup={handleSignup} />} />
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

        <main className="flex-1  md:pb-0 md:pl-28">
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