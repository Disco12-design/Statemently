import emailjs from "@emailjs/browser";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signOut,
  signInWithEmailAndPassword,
  signInAnonymously,
  linkWithCredential,
  reauthenticateWithCredential, // NEW — used by deleteOwnAccount
  EmailAuthProvider,
} from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc, // NEW — used by deleteFirebaseEmployeeAccount
  collection,
  query,
  where,
  getDocs,
  limit,
} from "firebase/firestore";
import { firebaseAuth, firebaseDB, PROFILES_COLLECTION } from "../config/firebase";

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const EMAILJS = {
  serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID || "",
  templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "",
  credentialsTemplateId: import.meta.env.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || "",
  publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY || "",
};


const loginEmailFor = (employeeID) =>
  `${employeeID.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-")}@login.statemently.local`;

export const employeeIDFromEmail = (email) => email?.split("@")[0] || "";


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

// Checks if an employee ID already has a *saved profile document* in
// Firestore. NOTE: this is NOT the same as "does a Firebase Auth
// account with this ID exist" — the Auth account is created earlier
// (see createFirebaseEmployeeAccount, called at email-verification
// time), while this profile doc is only written later by saveProfile
// (called at final "finish setup" time). So there's a window where
// the Auth account exists but this function still returns false.
// The actual source of truth for "is this employee ID taken" is
// Firebase Auth's own email-uniqueness check, which fires as an
// auth/email-already-in-use error from createUserWithEmailAndPassword
// / linkWithCredential. Treat this function as a fast, optimistic
// pre-check for UX only — always handle auth/email-already-in-use in
// the caller as the authoritative check.
export const employeeIDExists = async (employeeID) => {
  try {
    const snapshot = await getDoc(profileDocRef(employeeID));
    return snapshot.exists();
  } catch (err) {
    console.error("Failed to check employee ID:", err);
    return false;
  }
};

// NEW — checks whether a real user email is already attached to a
// saved profile. Queries across PROFILES_COLLECTION by the `email`
// field (which is distinct from the synthetic login email used for
// Firebase Auth). Same caveat as employeeIDExists: this only sees
// *saved* profiles (post "finish setup"), not accounts still mid-flow.
export const employeeEmailExists = async (email) => {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return false;

  try {
    const q = query(
      collection(firebaseDB, PROFILES_COLLECTION),
      where("email", "==", normalized),
      limit(1)
    );

    const snapshot = await getDocs(q);
    return !snapshot.empty;
  } catch (err) {
    console.error("Failed to check employee email:", err);
    return false;
  }
};

// Saves or updates an employee profile in Firestore.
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

// ---------- onboarding ----------
export const beginOnboarding = async () => {
  await useSessionPersistence();
  return signInAnonymously(firebaseAuth);
};


// ---------- firebase employee account creation ----------
export const createFirebaseEmployeeAccount = async (employeeID, accessKey) => {
  await useSessionPersistence();

  const email = loginEmailFor(employeeID);
  const currentUser = firebaseAuth.currentUser;

  const result = currentUser?.isAnonymous
    ? await linkWithCredential(currentUser, EmailAuthProvider.credential(email, accessKey))
    : await createUserWithEmailAndPassword(firebaseAuth, email, accessKey);


  await firebaseAuth.currentUser.getIdToken(true);

  return result;
};

// NEW — cleans up an account created by createFirebaseEmployeeAccount
// when setup is abandoned before saveProfile ever runs (e.g. the user
// cancels on step 2 or 3). This can only delete the CURRENTLY
// SIGNED-IN user via the client SDK (no admin privileges here), which
// lines up with how it's used: it's called right after the account
// for `employeeID` was created in this same session.
export const deleteFirebaseEmployeeAccount = async (employeeID) => {
  const user = firebaseAuth.currentUser;

  // Nothing was ever created (e.g. cancelled on step 1) — nothing to do.
  if (!user) return;

  const expectedEmail = loginEmailFor(employeeID);

  // Safety guard: only delete if the signed-in user actually matches
  // the employeeID we're being asked to clean up. Prevents ever
  // deleting the wrong account due to a stale/mismatched call.
  if (user.email !== expectedEmail) {
    console.error(
      "Skipped account cleanup: signed-in user does not match employeeID.",
      { expectedEmail, actualEmail: user.email }
    );
    return;
  }

  // Best-effort: remove any partial profile doc too, in case
  // saveProfile somehow ran before cancellation.
  try {
    await deleteDoc(profileDocRef(employeeID));
  } catch (err) {
    console.error("Failed to delete partial profile doc during cleanup:", err);
  }

  try {
    await user.delete();
  } catch (err) {
    console.error("Failed to delete Firebase Auth account during cleanup:", err);

    // If deletion fails (e.g. requires-recent-login), at least sign
    // out so the orphaned session doesn't linger in the browser. The
    // Auth account itself will still exist server-side in this case —
    // surface that to the caller so it can warn the user.
    await signOut(firebaseAuth).catch(() => {});
    throw err;
  }
};

// ---------- firebase employee authentication ----------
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

// ---------- self-service account deletion ----------
// The signed-in user deletes their own account. Unlike
// deleteFirebaseEmployeeAccount (which cleans up a just-created,
// still-mid-onboarding account within the same fresh session), this
// is called from an arbitrary point after login, so the session may
// no longer count as "recent" in Firebase's eyes — calling
// user.delete() directly can fail with auth/requires-recent-login.
// To avoid that, we re-authenticate with the user's access key
// (their password) immediately before deleting, which both refreshes
// the session AND confirms the person acting really knows the
// credentials — not just someone with an unattended, still-open tab.
export const deleteOwnAccount = async (employeeID, accessKey) => {
  const user = firebaseAuth.currentUser;

  if (!user) {
    throw new Error("No signed-in user to delete.");
  }

  const expectedEmail = loginEmailFor(employeeID);

  if (user.email !== expectedEmail) {
    // Shouldn't happen in normal use, but guards against ever
    // deleting the wrong account if session/props ever get out of sync.
    throw new Error("Signed-in user does not match the provided employee ID.");
  }

  const credential = EmailAuthProvider.credential(expectedEmail, accessKey);

  // Throws auth/wrong-password (or auth/invalid-credential on newer
  // SDKs) if the access key is incorrect — let the caller show that.
  await reauthenticateWithCredential(user, credential);

  // Remove the Firestore profile first. If this throws, the Auth
  // account is still intact and the user can safely retry — better
  // than deleting Auth first and silently stranding an orphaned
  // profile doc with no account behind it.
  await deleteDoc(profileDocRef(employeeID)).catch((err) => {
    console.error("Failed to delete profile doc:", err);
    throw err;
  });

  // Deleting the Auth user also signs them out.
  await user.delete();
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