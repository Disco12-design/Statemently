
import emailjs from "@emailjs/browser";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signOut,
  signInWithEmailAndPassword,
  deleteUser,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDB } from "../config/firebase";

const PROFILE_STORAGE_KEY = "statementlyProfiles";
const SESSION_STORAGE_KEY = "statementlySession";

// EmailJS settings loaded from the environment
const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID || "";
const EMAILJS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "";
const EMAILJS_CREDENTIALS_TEMPLATE_ID =
  import.meta.env.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || "";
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

// SECURITY FIX: the onboarding key is never shipped to the client bundle or
// read back from Firestore — it only ever exists as a document ID under
// /onboardingKeys/{key}, set once via the Firebase console. Firestore
// Security Rules allow "get" (existence check) but deny "list" and "write"
// from clients, so the guess is verified server-side and the real key is
// never exposed even when the guess is wrong.
export const verifySharedOnboardingKey = async (candidateKey) => {
  const trimmed = String(candidateKey || "").trim();
  if (!trimmed || trimmed.length > 200) return false;

  try {
    const snapshot = await getDoc(doc(firebaseDB, "onboardingKeys", trimmed));
    return snapshot.exists();
  } catch {
    // Permission-denied / invalid doc id (e.g. contains "/") means no match
    return false;
  }
};

// Finds a verified employee profile using their employee ID.
// Authentication is handled separately through Firebase.
export const findProfile = (employeeID) =>
  readProfiles().find(
    (profile) =>
      profile.employeeID.toLowerCase() === employeeID.trim().toLowerCase() &&
      profile.emailVerified,
  );

const getFirebaseLoginEmail = (employeeID) =>
  `${employeeID.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-")}@login.statemently.local`;

// Use session persistence so the Firebase login lasts for the current browser session.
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
  // Firebase handles the actual login and password verification.
  await useSessionPersistence();

  try {
    await signInWithEmailAndPassword(
      firebaseAuth,
      getFirebaseLoginEmail(employeeID),
      accessKey,
    ); 
  } catch {
    // Invalid credentials or an account that has not been set up in Firebase.
    return null;
  }

  // Firebase has confirmed the login, so we can build the basic user profile
  // from the authenticated account.
  const trimmedEmployeeID = employeeID.trim();
  const currentUser = firebaseAuth.currentUser;

  return {
    employeeID: trimmedEmployeeID,
    email: currentUser?.email || "",
    emailVerified: currentUser?.emailVerified ?? true,
    name: trimmedEmployeeID,
  };
};

// Check whether an employee ID is already registered.
export const employeeIDExists = (employeeID) =>
  readProfiles().some(
    (profile) =>
      profile.employeeID.toLowerCase() === employeeID.trim().toLowerCase(),
  );

export const saveProfile = (profile) => {
  const profiles = readProfiles();
  writeProfiles([...profiles, profile]);
};

// Generates random hexadecimal characters for access keys.
const generateRandomHex = (byteLength) => {
  const bytes = new Uint8Array(byteLength);

  if (crypto?.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(bytes, (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
};

export const generatePersonalAccessKey = () =>
  `STA-${generateRandomHex(12).toUpperCase()}`;

// Verification codes are valid for 10 minutes.
const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;

export const generateVerificationCode = () =>
  Math.floor(100000 + Math.random() * 900000).toString();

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

// Checks that the verification code exists, has not expired,
// and matches the code entered by the user.
export const isVerificationCodeValid = (challenge, submittedCode) => {
  if (!challenge) return false;
  if (Date.now() > challenge.expiresAt) return false;

  return submittedCode.trim() === challenge.code;
};

// Sends the employee their login details after registration.
export const sendCredentialsEmail = async (toEmail, employeeID, accessKey) => {
  return emailjs.send(
    EMAILJS_SERVICE_ID,
    EMAILJS_CREDENTIALS_TEMPLATE_ID,
    {
      to_email: toEmail,
      employee_id: employeeID,
      access_key: accessKey,
    },
    { publicKey: EMAILJS_PUBLIC_KEY },
  );
};

// Firebase creates login emails in the format:
// employeeID@login.statemently.local
const extractEmployeeIDFromEmail = (firebaseEmail) => {
  return firebaseEmail?.split("@")[0] || "";
};

export const startSession = (profile) => {
  const session = {
    user: {
      name: profile.name || profile.employeeID,
    },
    // Keep the app session active for one hour.
    expiresAt: Date.now() + 60 * 60 * 1000,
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
    let session = JSON.parse(
      sessionStorage.getItem(SESSION_STORAGE_KEY),
    );

    // If the app session is missing, use the current Firebase user
    // to restore it after a page refresh.
    if (!session) {
      const currentUser = firebaseAuth.currentUser;

      if (currentUser && currentUser.email) {
        session = {
          user: {
            name: extractEmployeeIDFromEmail(currentUser.email),
            employeeID: extractEmployeeIDFromEmail(currentUser.email),
            email: currentUser.email,
          },
          expiresAt: Date.now() + 60 * 60 * 1000,
        };

        sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify(session),
        );

        return session;
      }

      return null;
    }

    // Onboarding sessions do not require Firebase authentication.
    if (session.onboarding) return session;

    // Remove the session if it has passed its expiry time.
    if (session.expiresAt && Date.now() > session.expiresAt) {
      clearSession();
      return null;
    }

    // Make sure the Firebase account is still signed in.
    const currentUser = firebaseAuth.currentUser;

    if (!currentUser || !currentUser.email) {
      clearSession();
      return null;
    }

    // Always take the employee ID and email from the current Firebase account.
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
  // Clear the local session data first.
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(PROFILE_STORAGE_KEY);

  // Then sign the user out of Firebase.
  try {
    await signOut(firebaseAuth);
  } catch (err) {
    console.error("Error during Firebase signOut:", err);
  }
};

// Gets a fresh Firebase ID token before performing operations
// that require an authenticated user.
export const ensureValidToken = async () => {
  const user = firebaseAuth.currentUser;

  if (!user) return null;

  try {
    // Force Firebase to refresh the token instead of using its cached version.
    const idToken = await user.getIdToken(true);
    return idToken;
  } catch (err) {
    // If the token cannot be refreshed, end the current session.
    console.error("Token validation failed, clearing session:", err);
    await clearSession();
    return null;
  }
};

