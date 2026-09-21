const { getFirestore } = require("firebase-admin/firestore");
const crypto = require("crypto");

// Match this to your existing PROFILES_COLLECTION constant value.
const PROFILES_COLLECTION = "profiles";
const ONBOARDING_SESSIONS_COLLECTION = "onboardingSessions";
const VERIFICATION_COLLECTION = "verificationChallenges";

const db = () => getFirestore();

const loginEmailFor = (employeeID) =>
  `${employeeID.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-")}@login.statemently.local`;

const profileDocRef = (employeeID) =>
  db().collection(PROFILES_COLLECTION).doc(loginEmailFor(employeeID));

const employeeIDExists = async (employeeID) => {
  const snap = await profileDocRef(employeeID).get();
  return snap.exists;
};

// ---------- onboarding session tokens ----------
// Ties verify-key -> send-code -> verify-code -> create-account together so
// create-account can't be called without having passed the earlier gates.

const ONBOARDING_SESSION_TTL_MS = 30 * 60 * 1000; // 30 min

const createOnboardingSession = async () => {
  const token = crypto.randomBytes(24).toString("hex");
  await db()
    .collection(ONBOARDING_SESSIONS_COLLECTION)
    .doc(token)
    .set({
      keyValidated: true,
      codeSentTo: null,
      codeVerified: false,
      employeeID: null,
      createdAt: Date.now(),
      expiresAt: Date.now() + ONBOARDING_SESSION_TTL_MS,
    });
  return token;
};

// Retrieves an onboarding session by its token. Returns null if the session doesn't exist or has expired.
const getOnboardingSession = async (token) => {
  if (!token) return null;
  const snap = await db().collection(ONBOARDING_SESSIONS_COLLECTION).doc(token).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (data.expiresAt < Date.now()) return null;
  return data;
};

// Updates an existing onboarding session with the provided patch data.
const updateOnboardingSession = async (token, patch) => {
  await db().collection(ONBOARDING_SESSIONS_COLLECTION).doc(token).set(patch, { merge: true });
};

// Deletes an onboarding session by its token.
const deleteOnboardingSession = async (token) => {
  await db().collection(ONBOARDING_SESSIONS_COLLECTION).doc(token).delete().catch(() => {});
};

// ---------- verification codes (hashed at rest) ----------

const CODE_TTL_MS = 10 * 60 * 1000;

const hashCode = (code) => crypto.createHash("sha256").update(code).digest("hex");

const generateVerificationCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const storeVerificationCode = async (employeeID, code) => {
  await db()
    .collection(VERIFICATION_COLLECTION)
    .doc(employeeID)
    .set({
      codeHash: hashCode(code),
      expiresAt: Date.now() + CODE_TTL_MS,
      verified: false,
    });
};

// Checks if the submitted verification code matches the stored hash and is still valid. Marks the code as verified if successful.
const checkVerificationCode = async (employeeID, submittedCode) => {
  const ref = db().collection(VERIFICATION_COLLECTION).doc(employeeID);
  const snap = await ref.get();
  if (!snap.exists) return false;

  const data = snap.data();
  if (Date.now() > data.expiresAt) return false;
  if (hashCode(submittedCode) !== data.codeHash) return false;

  await ref.set({ verified: true }, { merge: true });
  return true;
};

// Checks if the verification code for the given employee ID has been successfully verified.
const wasCodeVerified = async (employeeID) => {
  const snap = await db().collection(VERIFICATION_COLLECTION).doc(employeeID).get();
  return snap.exists && snap.data().verified === true;
};

// Deletes the verification challenge for the given employee ID.
const deleteVerificationChallenge = async (employeeID) => {
  await db().collection(VERIFICATION_COLLECTION).doc(employeeID).delete().catch(() => {});
};

module.exports = {
  PROFILES_COLLECTION,
  loginEmailFor,
  profileDocRef,
  employeeIDExists,
  createOnboardingSession,
  getOnboardingSession,
  updateOnboardingSession,
  deleteOnboardingSession,
  generateVerificationCode,
  storeVerificationCode,
  checkVerificationCode,
  wasCodeVerified,
  deleteVerificationChallenge,
};