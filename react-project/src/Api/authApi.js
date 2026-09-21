import { signInWithCustomToken, setPersistence, browserSessionPersistence } from "firebase/auth";
import { firebaseAuth } from "../config/firebase";


const API_BASE = import.meta.env.VITE_API_BASE_URL;

const postJSON = async (path, body) => {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || "Request failed");
    err.status = res.status;
    err.retryAfterSeconds = data.retryAfterSeconds;
    throw err;
  }

  return data;
};

// ---------- onboarding (replaces verifySharedOnboardingKey) ----------
// Returns a sessionToken that must be threaded through the rest of the flow.
export const verifySharedOnboardingKey = async (key) => {
  try {
    const { sessionToken } = await postJSON("/onboarding/verify-key", { key });
    return sessionToken; // falsy-checkable; keep old call sites working by checking truthiness
  } catch {
    return null;
  }
};

// ---------- send + verify code (replaces the old client-side EmailJS calls) ----------
export const sendVerificationCode = (sessionToken, employeeID, email) =>
  postJSON("/onboarding/send-code", { sessionToken, employeeID, email });

export const verifyCode = (sessionToken, code) =>
  postJSON("/onboarding/verify-code", { sessionToken, code });

// ---------- account creation (replaces createFirebaseEmployeeAccount + saveProfile) ----------
export const createEmployeeAccount = (sessionToken, accessKey, profile) =>
  postJSON("/onboarding/create-account", { sessionToken, accessKey, profile });

// ---------- login (replaces authenticateEmployee's signInWithEmailAndPassword) ----------
export const authenticateEmployee = async (employeeID, accessKey) => {
  const { customToken } = await postJSON("/auth/login", { employeeID, accessKey });

  await setPersistence(firebaseAuth, browserSessionPersistence);
  const result = await signInWithCustomToken(firebaseAuth, customToken);

  return {
    employeeID: employeeID.trim(),
    email: result.user?.email || "",
    emailVerified: result.user?.emailVerified ?? true,
    name: employeeID.trim(),
  };
};