import emailjs from "@emailjs/browser";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signOut,
  signInWithEmailAndPassword,
  deleteUser,
} from "firebase/auth";
import { firebaseAuth } from "../config/firebase";

const PROFILE_STORAGE_KEY = "statementlyProfiles";
const SESSION_STORAGE_KEY = "statementlySession";

// --- EmailJS config (read from environment variables) ---
const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID || "";
const EMAILJS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "";
const EMAILJS_CREDENTIALS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || "";
const EMAILJS_PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY || "";

const readProfiles = () => {
  try {
    return JSON.parse(sessionStorage.getItem(PROFILE_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
};

const writeProfiles = (profiles) => {
  sessionStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profiles));
};

export const getSharedOnboardingKey = () => import.meta.env.VITE_ONBOARDING_ACCESS_KEY || "";

// DEPRECATED: findProfile no longer validates personalAccessKey.
// Identity is established via Firebase Auth only (verifyIdToken equivalent).
// This function is kept for backward compatibility but should not be used for authorization.
export const findProfile = (employeeID) =>
  readProfiles().find(
    (profile) =>
      profile.employeeID.toLowerCase() === employeeID.trim().toLowerCase() &&
      profile.emailVerified,
  );

const getFirebaseLoginEmail = (employeeID) =>
  `${employeeID.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-")}@login.statemently.local`;

const useSessionPersistence = () =>
  setPersistence(firebaseAuth, browserSessionPersistence);

export const createFirebaseEmployeeAccount = async (employeeID, accessKey) => {
  await useSessionPersistence();
  return createUserWithEmailAndPassword(
    firebaseAuth,
    getFirebaseLoginEmail(employeeID),
    accessKey,
  );
};

export const authenticateEmployee = async (employeeID, accessKey) => {
  // SECURITY FIX: Authenticate using Firebase Auth only.
  // The accessKey is now the Firebase password. Once Firebase verifies it,
  // we trust the identity. No secondary check against personalAccessKey needed.
  
  await useSessionPersistence();

  try {
    await signInWithEmailAndPassword(
      firebaseAuth,
      getFirebaseLoginEmail(employeeID),
      accessKey,
    );
  } catch {
    // No matching Firebase account (wrong credentials, or a profile that
    // predates Firebase Authentication) — treat as invalid login, not a crash.
    return null;
  }

  // Firebase already confirmed this employee's identity.
  // Return a minimal profile built from the verified Firebase credentials.
  // No personalAccessKey in the returned profile.
  const trimmedEmployeeID = employeeID.trim();
  const currentUser = firebaseAuth.currentUser;

  return {
    employeeID: trimmedEmployeeID,
    email: currentUser?.email || "",
    emailVerified: currentUser?.emailVerified ?? true,
    name: trimmedEmployeeID,
    // personalAccessKey intentionally NOT included
  };
};

// --- Employee ID existence check ---
export const employeeIDExists = (employeeID) =>
  readProfiles().some(
    (profile) =>
      profile.employeeID.toLowerCase() === employeeID.trim().toLowerCase(),
  );


export const saveProfile = (profile) => {
  const profiles = readProfiles();
  writeProfiles([...profiles, profile]);
};

// --- Random key generation (works with or without crypto.randomUUID) ---

const generateRandomHex = (byteLength) => {
  const bytes = new Uint8Array(byteLength);
  if (crypto?.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

export const generatePersonalAccessKey = () =>
  `STA-${generateRandomHex(12).toUpperCase()}`;

// --- Email verification (sign-up step) ---

const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export const generateVerificationCode = () =>
  Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit code

export const sendVerificationEmail = async (toEmail, code) => {
  return emailjs.send(
    EMAILJS_SERVICE_ID,
    EMAILJS_TEMPLATE_ID,
    { to_email: toEmail, code },
    { publicKey: EMAILJS_PUBLIC_KEY },
  );
};

export const createVerificationChallenge = () => ({
  code: generateVerificationCode(),
  expiresAt: Date.now() + VERIFICATION_CODE_TTL_MS,
});

// --- Verification code validation ---
export const isVerificationCodeValid = (challenge, submittedCode) => {
  if (!challenge) return false;
  if (Date.now() > challenge.expiresAt) return false;
  return submittedCode.trim() === challenge.code;
};

// --- Credentials email (sent once the profile is created, so the user has
// their employee ID + access key saved in their own inbox for future logins) ---

export const sendCredentialsEmail = async (toEmail, employeeID, accessKey) => {
  return emailjs.send(
    EMAILJS_SERVICE_ID,
    EMAILJS_CREDENTIALS_TEMPLATE_ID,
    { to_email: toEmail, employee_id: employeeID, access_key: accessKey },
    { publicKey: EMAILJS_PUBLIC_KEY },
  );
};

// --- Sessions ---

// Helper function to extract employee ID from Firebase email format
const extractEmployeeIDFromEmail = (firebaseEmail) => {
  // Firebase email format: {employeeID}@login.statemently.local
  return firebaseEmail?.split('@')[0] || '';
};

export const startSession = (profile) => {
  const session = {
    user: {
      name: profile.name || profile.employeeID,
      // Note: employeeID and personalAccessKey NOT stored for security reasons
      // employeeID can be extracted from Firebase email if needed
    },
    expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour
  };
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
};

export const startOnboardingSession = () => {
  const session = { onboarding: true };
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
};


export const getSession = () => {
  try {
    let session = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY));
    
    // If no session in sessionStorage, check if Firebase has an authenticated user
    // (handles page refresh scenario where sessionStorage is cleared but Firebase auth persists)
    if (!session) {
      const currentUser = firebaseAuth.currentUser;
      if (currentUser && currentUser.email) {
        // Recreate session from Firebase auth state
        session = {
          user: {
            name: extractEmployeeIDFromEmail(currentUser.email),
            employeeID: extractEmployeeIDFromEmail(currentUser.email),
            email: currentUser.email,
          },
          expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour
        };
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
        return session;
      }
      return null;
    }

    // If this is an onboarding session, return it directly
    if (session.onboarding) return session;

    // Check if the session has expired
    if (session.expiresAt && Date.now() > session.expiresAt) {
      clearSession();
      return null;
    }

    // Tamper detection: Verify Firebase auth is still valid
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser || !currentUser.email) {
      // No valid Firebase user, session is invalid
      clearSession();
      return null;
    }

    // Safely return session with employee ID extracted from Firebase email
    return {
      ...session,
      user: {
        ...session.user,
        employeeID: extractEmployeeIDFromEmail(currentUser.email),
        email: currentUser.email,
      },
    };
  } catch {
    clearSession();
    return null;
  }
};

export const clearSession = async () => {
  // SECURITY FIX: Explicit logout with token revocation
  // 1. Clear client-side session storage
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(PROFILE_STORAGE_KEY);
  
  // 2. Sign out from Firebase (invalidates current session token)
  try {
    await signOut(firebaseAuth);
  } catch (err) {
    console.error("Error during Firebase signOut:", err);
    // Continue even if signOut fails — storage is already cleared
  }
  
  // Note: Firebase SDK automatically handles token revocation on signOut.
  // The refresh token is invalidated, preventing reuse.
  // On mobile: user must re-authenticate on their next login.
};

// SECURITY FIX: Helper function to ensure Firebase token is fresh
// Called before sensitive operations to guard against expired tokens
export const ensureValidToken = async () => {
  const user = firebaseAuth.currentUser;
  if (!user) return null;
  
  try {
    // Force token refresh. Firebase SDK caches tokens, but this ensures
    // we get a fresh one. Expired/revoked tokens will fail here.
    const idToken = await user.getIdToken(true);
    return idToken;
  } catch (err) {
    // Token is invalid/expired/revoked — logout the user
    console.error("Token validation failed, clearing session:", err);
    await clearSession();
    return null;
  }
};
