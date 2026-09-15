import emailjs from "@emailjs/browser";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signOut,
  signInWithEmailAndPassword,
  signInAnonymously,
  linkWithCredential,
  EmailAuthProvider,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDB, PROFILES_COLLECTION } from "../config/firebase";

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const EMAILJS = {
  serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID || "",
  templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "",
  credentialsTemplateId: import.meta.env.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || "",
  publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY || "",
};

// ---------- helpers ----------

// Firebase login emails look like employeeID@login.statemently.local
const loginEmailFor = (employeeID) =>
  `${employeeID.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-")}@login.statemently.local`;

export const employeeIDFromEmail = (email) => email?.split("@")[0] || "";

// Profile documents are keyed by the full login email (not just the
// employee ID) because the Firestore security rules check
// `request.auth.token.email == loginEmail` on the document ID itself.
const profileDocRef = (employeeID) =>
  doc(firebaseDB, PROFILES_COLLECTION, loginEmailFor(employeeID));

// ---------- Firestore profile storage (replaces the old sessionStorage array) ----------

export const findProfile = async (employeeID) => {
  try {
    const snapshot = await getDoc(profileDocRef(employeeID));
    if (!snapshot.exists()) return null;

    const data = snapshot.data();
    return data.emailVerified ? data : null;
  } catch (err) {
    console.error("Failed to look up profile:", err);
    return null;
  }
};

export const employeeIDExists = async (employeeID) => {
  try {
    const snapshot = await getDoc(profileDocRef(employeeID));
    return snapshot.exists();
  } catch (err) {
    console.error("Failed to check employee ID:", err);
    return false;
  }
};

export const saveProfile = async (profile) => {
  await setDoc(profileDocRef(profile.employeeID), profile);
};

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

const useSessionPersistence = () =>
  setPersistence(firebaseAuth, browserSessionPersistence);

// Starts a temporary, nameless Firebase session for someone who has just
// entered a valid access key but hasn't chosen a username/password yet.
// This is what makes onboarding progress "known" to Firebase without us
// having to store anything in the browser ourselves.
export const beginOnboarding = async () => {
  await useSessionPersistence();
  return signInAnonymously(firebaseAuth);
};

// Turns the temporary onboarding account into a real employee account,
// keeping the same Firebase UID (so nothing about the session is lost).
// Falls back to creating a brand-new account if there's no anonymous
// session in progress for some reason.
export const createFirebaseEmployeeAccount = async (employeeID, accessKey) => {
  await useSessionPersistence();

  const email = loginEmailFor(employeeID);
  const currentUser = firebaseAuth.currentUser;

  const result = currentUser?.isAnonymous
    ? await linkWithCredential(currentUser, EmailAuthProvider.credential(email, accessKey))
    : await createUserWithEmailAndPassword(firebaseAuth, email, accessKey);

  // Force-refresh the ID token so it reflects the new email address
  // immediately. Without this, the very next Firestore write (saving the
  // profile) can be rejected because the cached token still looks
  // "anonymous" to the security rules.
  await firebaseAuth.currentUser.getIdToken(true);

  return result;
};

// ---------- firebase authentication ----------
// Note: this intentionally lets errors propagate (instead of catching
// them) so the calling UI can tell the difference between "wrong
// credentials" and "too many attempts" (Firebase's own built-in,
// server-side rate limiting) and show the right message for each.
export const authenticateEmployee = async (employeeID, accessKey) => {
  await useSessionPersistence();

  await signInWithEmailAndPassword(firebaseAuth, loginEmailFor(employeeID), accessKey);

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

// ---------- session ----------
// There is no more custom session object or sessionStorage. Firebase
// Auth's own state (firebaseAuth.currentUser) IS the session. App.jsx
// listens to onAuthStateChanged and rebuilds what it needs from there
// and from Firestore (see findProfile above).

// Signs the user out completely. Nothing else needs cleaning up.
export const clearSession = async () => {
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