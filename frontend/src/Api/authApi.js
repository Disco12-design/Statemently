import { signInWithCustomToken, setPersistence, browserSessionPersistence } from "firebase/auth";
import { firebaseAuth } from "../config/firebase";


const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5001").replace(/\/$/, "");

const postJSON = async (path, body) => {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (netErr) {
    const err = new Error("Unable to connect to the backend server. Please verify the backend is running.");
    err.status = 0;
    err.originalError = netErr;
    throw err;
  }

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
// Verifies onboarding key against backend, returns { valid: true, sessionToken }
export const verifySharedOnboardingKey = async (key) => {
  const data = await postJSON("/onboarding/verify-key", { key });
  return data;
};

// ---------- send + verify code (replaces the old client-side EmailJS calls) ----------
export const sendVerificationCode = (sessionToken, employeeID, email) =>
  postJSON("/onboarding/send-code", { sessionToken, employeeID, email });

export const verifyCode = (sessionToken, code) =>
  postJSON("/onboarding/verify-code", { sessionToken, code });

// ---------- account creation (replaces createFirebaseEmployeeAccount + saveProfile) ----------
// Calls create-account on the backend, then immediately signs the browser
// into Firebase using the custom token returned in the response, so the
// user ends up with a real Firebase session without being asked for their
// credentials a second time.
export const createEmployeeAccount = async (sessionToken, accessKey, profile) => {
  const data = await postJSON("/onboarding/create-account", { sessionToken, accessKey, profile });

  // data = { created: true, uid, customToken }
  await setPersistence(firebaseAuth, browserSessionPersistence);
  const result = await signInWithCustomToken(firebaseAuth, data.customToken);

  return {
    employeeID: profile?.employeeID || "",
    email: result.user?.email || "",
    emailVerified: result.user?.emailVerified ?? true,
    name: profile?.employeeID || "",
  };
};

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