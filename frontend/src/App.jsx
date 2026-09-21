import { useState, useEffect } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";

import Sidebar from "./components/layout/Sidebar";
import Dashboard from "./pages/Dashboard";
import Reader from "./pages/Reader";
import History from "./pages/History";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Profile from "./pages/profile";
import { Classic } from "./components/loading-ui/classic";
import { clearSession, findProfile, employeeIDFromEmail } from "./services/auth";
import { firebaseAuth } from "./config/firebase";

function App() {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  // Firebase is now the ONLY source of truth for session state.
  // Every time Firebase's auth state changes (login, logout, token
  // refresh, tab reopened) this rebuilds `session` from scratch —
  // nothing is ever read from or written to browser storage.
  useEffect(() => {
    const unsubscribe = firebaseAuth.onAuthStateChanged(async (firebaseUser) => {
      if (!firebaseUser) {
        // Nobody signed in.
        setSession(null);
        setIsAuthReady(true);
        return;
      }

      if (firebaseUser.isAnonymous) {
        // Temporary onboarding account — access key accepted, but the
        // employee hasn't finished setting up their profile yet.
        setSession({ onboarding: true });
        setIsAuthReady(true);
        return;
      }

      // A real employee account is signed in — fetch their saved profile.
      const employeeID = employeeIDFromEmail(firebaseUser.email);
      const profile = await findProfile(employeeID);

      setSession(
        profile
          ? {
              user: {
                name: profile.name || profile.employeeID,
                employeeID: profile.employeeID,
                email: firebaseUser.email,
              },
            }
          : { onboarding: true } // safety net: signed in but no profile doc saved
      );
      setIsAuthReady(true);
    });

    return unsubscribe;
  }, []);

  // Called after a successful login, or after Signup.jsx starts
  // onboarding. Firebase already updated its own auth state by this
  // point (onAuthStateChanged above will fire on its own), so this
  // just needs to send the user to the right screen.
  const handleLogin = ({ onboarding, profile } = {}) => {
    if (onboarding) {
      navigate("/profile", { replace: true });
      return { success: true };
    }

    // Linking the anonymous onboarding account to a real email/password
    // account does NOT fire onAuthStateChanged (the user stays "signed
    // in" the whole time from Firebase's point of view). So instead of
    // waiting for an event that will never come, update the session
    // directly from the profile we already have in hand.
    if (profile) {
      setSession({
        user: {
          name: profile.name || profile.employeeID,
          employeeID: profile.employeeID,
          email: profile.email,
        },
      });
    }

    setJustLoggedIn(true);
    navigate("/dashboard", { replace: true });
    return { success: true };
  };

  // Called after a valid access key is accepted on the Signup screen.
  const handleSignup = ({ onboarding, sessionToken }) => {
    if (onboarding) {
      if (sessionToken) {
        sessionStorage.setItem("onboardingSessionToken", sessionToken);
      }
      navigate("/profile", { replace: true });
      return { success: true };
    }
  };

  // Handle user logout and clear session state
  const handleLogout = async () => {
    sessionStorage.removeItem("onboardingSessionToken");
    await clearSession();
    setSession(null);
    navigate("/login", { replace: true });
  };

  const renderContent = () => {
    // Show loading state while Firebase auth initializes
    if (!isAuthReady) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-black/60">
          <div className="text-center">
            <div className="mb-4 inline-flex">
              <Classic className="size-12 text-black" />
            </div>
            <p className="text-sm font-medium text-white">Loading...</p>
          </div>
        </div>
      );
    }

    // Show login/signup routes if the user is not authenticated
    if (!session) {
      return (
        <Routes>
          <Route path="/login" element={<Login onLogin={handleLogin} />} />
          <Route path="/signup" element={<Signup onSignup={handleSignup} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      );
    }

    // Show onboarding routes if the user has not completed onboarding
    if (session.onboarding) {
      return (
        <Routes>
          <Route
            path="/profile"
            element={
              <Profile session={session} onComplete={handleLogin} onCancel={handleLogout} />
            }
          />
          <Route path="*" element={<Navigate to="/profile" replace />} />
        </Routes>
      );
    }

    const user = session.user;
    // Render the main application layout once the user is authenticated and onboarding is complete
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
            <Route
              path="/profile"
              element={<Profile session={session} onCancel={handleLogout} />}
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    );
  };

  return renderContent();
}

export default App;