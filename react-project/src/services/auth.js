import emailjs from "@emailjs/browser";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signOut,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDB } from "../config/firebase";

const PROFILE_KEY = "statementlyProfiles";
const SESSION_KEY = "statementlySession";
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const EMAILJS = {
  serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID || "",
  templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "",
  credentialsTemplateId: import.meta.env.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || "",
  publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY || "",
};

// ---------- local profile storage ----------

const readProfiles = () => {
  try {
    return JSON.parse(sessionStorage.getItem(PROFILE_KEY)) || [];
  } catch {
    return [];
  }
};

// ---------- local profile writing ----------
const writeProfiles = (profiles) =>
  sessionStorage.setItem(PROFILE_KEY, JSON.stringify(profiles));

export const findProfile = (employeeID) =>
  readProfiles().find(
    (p) =>
      p.employeeID.toLowerCase() === employeeID.trim().toLowerCase() &&
      p.emailVerified,
  );

export const employeeIDExists = (employeeID) =>
  readProfiles().some(
    (p) => p.employeeID.toLowerCase() === employeeID.trim().toLowerCase(),
  );

export const saveProfile = (profile) => writeProfiles([...readProfiles(), profile]);

// ---------- onboarding key check ----------

export const verifySharedOnboardingKey = async (candidateKey) => {
  const key = String(candidateKey || "").trim();
  if (!key || key.length > 200) return false;

  try {
    const snapshot = await getDoc(doc(firebaseDB, "onboardingKeys", key));
    return snapshot.exists();
  } catch {
    return false; 
  }
};

// ---------- firebase auth ----------

const loginEmailFor = (employeeID) =>
  `${employeeID.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-")}@login.statemently.local`;

const useSessionPersistence = () =>
  setPersistence(firebaseAuth, browserSessionPersistence);

export const createFirebaseEmployeeAccount = async (employeeID, accessKey) => {
  await useSessionPersistence();
  return createUserWithEmailAndPassword(
    firebaseAuth,
    loginEmailFor(employeeID),
    accessKey,
  );
};

// ---------- firebase authentication ----------
export const authenticateEmployee = async (employeeID, accessKey) => {
  await useSessionPersistence();

  try {
    await signInWithEmailAndPassword(firebaseAuth, loginEmailFor(employeeID), accessKey);
  } catch {
    return null; 
  }

  const trimmedID = employeeID.trim();
  const currentUser = firebaseAuth.currentUser;

  return {
    employeeID: trimmedID,
    email: currentUser?.email || "",
    emailVerified: currentUser?.emailVerified ?? true,
    name: trimmedID,
  };
};

// ---------- access keys & verification codes ----------

const randomHex = (byteLength) => {
  const bytes = new Uint8Array(byteLength);

  if (crypto?.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) bytes[i] = Math.floor(Math.random() * 256);
  }

  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

export const generatePersonalAccessKey = () => `STA-${randomHex(12).toUpperCase()}`;

export const generateVerificationCode = () =>
  Math.floor(100000 + Math.random() * 900000).toString();

export const createVerificationChallenge = () => ({
  code: generateVerificationCode(),
  expiresAt: Date.now() + CODE_TTL_MS,
});

// ---------- verification code validation ----------
export const isVerificationCodeValid = (challenge, submittedCode) =>
  !!challenge &&
  Date.now() <= challenge.expiresAt &&
  submittedCode.trim() === challenge.code;

// ---------- emails ----------

export const sendVerificationEmail = (toEmail, code) =>
  emailjs.send(
    EMAILJS.serviceId,
    EMAILJS.templateId,
    { to_email: toEmail, code },
    { publicKey: EMAILJS.publicKey },
  );

export const sendCredentialsEmail = (toEmail, employeeID, accessKey) =>
  emailjs.send(
    EMAILJS.serviceId,
    EMAILJS.credentialsTemplateId,
    { to_email: toEmail, employee_id: employeeID, access_key: accessKey },
    { publicKey: EMAILJS.publicKey },
  );

// ---------- app session ----------

// Firebase login emails look like employeeID@login.statemently.local
const employeeIDFromEmail = (email) => email?.split("@")[0] || "";

// ---------- session management ----------
export const startSession = (profile) => {
  const session = {
    user: { name: profile.name || profile.employeeID },
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
};

export const startOnboardingSession = () => {
  const session = { onboarding: true };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
};

const restoreSessionFromFirebaseUser = () => {
  const currentUser = firebaseAuth.currentUser;
  if (!currentUser?.email) return null;

  const employeeID = employeeIDFromEmail(currentUser.email);
  const session = {
    user: { name: employeeID, employeeID, email: currentUser.email },
    expiresAt: Date.now() + SESSION_TTL_MS,
  };

  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
};

// ---------- session restoration ----------
export const getSession = () => {
  let session;

  try {
    session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    clearSession();
    return null;
  }

  if (!session) return restoreSessionFromFirebaseUser();
  if (session.onboarding) return session;

  if (session.expiresAt && Date.now() > session.expiresAt) {
    clearSession();
    return null;
  }

  const currentUser = firebaseAuth.currentUser;
  if (!currentUser?.email) {
    clearSession();
    return null;
  }

  return {
    ...session,
    user: {
      ...session.user,
      employeeID: employeeIDFromEmail(currentUser.email),
      email: currentUser.email,
    },
  };
};

export const clearSession = async () => {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(PROFILE_KEY);

  try {
    await signOut(firebaseAuth);
  } catch (err) {
    console.error("Error during Firebase signOut:", err);
  }
};

// Forces a fresh Firebase ID token; clears the session if refresh fails.
export const ensureValidToken = async () => {
  const user = firebaseAuth.currentUser;
  if (!user) return null;

  try {
    return await user.getIdToken(true);
  } catch (err) {
    console.error("Token validation failed, clearing session:", err);
    await clearSession();
    return null;
  }
};