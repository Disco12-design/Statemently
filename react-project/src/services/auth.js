import emailjs from "@emailjs/browser";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signOut,
  signInWithEmailAndPassword,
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

export const findProfile = (employeeID, personalAccessKey) =>
  readProfiles().find(
    (profile) =>
      profile.employeeID.toLowerCase() === employeeID.trim().toLowerCase() &&
      profile.personalAccessKey === personalAccessKey.trim() &&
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

  // Firebase already confirmed this employee's identity. The local profile
  // cache may be missing on this device/browser, so fall back to a minimal
  // profile built from the credentials Firebase just verified.
  const trimmedEmployeeID = employeeID.trim();

  return (
    findProfile(trimmedEmployeeID, accessKey) || {
      employeeID: trimmedEmployeeID,
      email: firebaseAuth.currentUser?.email || "",
      personalAccessKey: accessKey.trim(),
      emailVerified: true,
      name: trimmedEmployeeID,
    }
  );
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
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(PROFILE_STORAGE_KEY);
  await signOut(firebaseAuth);
};
