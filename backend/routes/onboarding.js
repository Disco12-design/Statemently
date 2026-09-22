require("dotenv").config();
const express = require("express");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const { isLocked, recordFailure, clearAttempts } = require("../lib/rateLimiter");
const { emailjsPrivateKey } = require("../lib/config");
const { sendVerificationEmail, sendCredentialsEmail } = require("../lib/email");
const profiles = require("../lib/profiles");

const router = express.Router();

const LIMITS = {
  "onboarding-key": { maxAttempts: 8, windowMs: 15 * 60 * 1000, lockoutMs: 30 * 60 * 1000 },
  "send-code": { maxAttempts: 5, windowMs: 15 * 60 * 1000, lockoutMs: 30 * 60 * 1000 },
  "verify-code": { maxAttempts: 6, windowMs: 15 * 60 * 1000, lockoutMs: 30 * 60 * 1000 },
  "create-account": { maxAttempts: 10, windowMs: 15 * 60 * 1000, lockoutMs: 30 * 60 * 1000 },
};

const identifierFor = (req, employeeID) => `${req.ip}:${employeeID || "anon"}`;

const rejectIfLocked = async (bucket, identifier, res) => {
  const { locked, retryAfterSeconds } = await isLocked(bucket, identifier);
  if (locked) {
    res.status(429).json({ error: "Too many attempts. Try again later.", retryAfterSeconds });
  }
  return locked;
};

const requireSession = async (sessionToken, isValid, res, message = "Onboarding session invalid or expired. Start over.") => {
  const session = await profiles.getOnboardingSession(sessionToken);
  if (!session || !isValid(session)) {
    res.status(401).json({ error: message });
    return null;
  }
  return session;
};

// ---------- POST /onboarding/verify-key ----------
router.post("/verify-key", async (req, res) => {
  const key = String(req.body?.key || "").trim();
  const identifier = identifierFor(req);

  if (await rejectIfLocked("onboarding-key", identifier, res)) return;

  if (!key || key.length > 200) {
    await recordFailure("onboarding-key", identifier, LIMITS["onboarding-key"]);
    return res.status(400).json({ error: "Invalid onboarding key." });
  }

  const keySnap = await getFirestore().collection("onboardingKeys").doc(key).get();
  if (!keySnap.exists) {
    await recordFailure("onboarding-key", identifier, LIMITS["onboarding-key"]);
    return res.status(400).json({ error: "Invalid onboarding key." });
  }

  await clearAttempts("onboarding-key", identifier);
  const sessionToken = await profiles.createOnboardingSession();
  return res.json({ valid: true, sessionToken });
});

// ---------- POST /onboarding/send-code ----------
router.post("/send-code", async (req, res) => {
  const { sessionToken, employeeID, email } = req.body || {};
  const identifier = identifierFor(req, employeeID);

  if (await rejectIfLocked("send-code", identifier, res)) return;

  const session = await requireSession(sessionToken, (s) => s.keyValidated, res);
  if (!session) {
    await recordFailure("send-code", identifier, LIMITS["send-code"]);
    return;
  }

  if (!employeeID || !email) {
    return res.status(400).json({ error: "employeeID and email are required." });
  }

  if (await profiles.employeeIDExists(employeeID)) {
    // Generic message — don't reveal existence either way.
    return res.status(400).json({ error: "Unable to start verification for this employee ID." });
  }

  const code = profiles.generateVerificationCode();
  await profiles.storeVerificationCode(employeeID, code);
  await profiles.updateOnboardingSession(sessionToken, { employeeID, codeSentTo: email });

  // Codes are hashed at rest (lib/profiles.js) — this is the only
  // place the plaintext code is visible. TODO: remove before production.
  console.log(`[dev] verification code for ${employeeID}: ${code}`);

  await sendVerificationEmail(email, code, emailjsPrivateKey.value());
  await clearAttempts("send-code", identifier);
  return res.json({ sent: true });
});

// ---------- POST /onboarding/verify-code ----------
router.post("/verify-code", async (req, res) => {
  const { sessionToken, code } = req.body || {};

  const session = await requireSession(sessionToken, (s) => s.employeeID, res);
  if (!session) return;

  const identifier = identifierFor(req, session.employeeID);
  if (await rejectIfLocked("verify-code", identifier, res)) return;

  const ok = code && (await profiles.checkVerificationCode(session.employeeID, String(code).trim()));
  if (!ok) {
    await recordFailure("verify-code", identifier, LIMITS["verify-code"]);
    return res.status(400).json({ error: "Invalid or expired code." });
  }

  await clearAttempts("verify-code", identifier);
  await profiles.updateOnboardingSession(sessionToken, { codeVerified: true });
  return res.json({ verified: true });
});

// ---------- POST /onboarding/create-account ----------

const getOrCreateAuthUser = async ({ session, sessionToken, employeeID, loginEmail, accessKey }) => {
  if (session.uid) {
    return getAuth().getUser(session.uid);
  }

  const userRecord = await getAuth().createUser({
    email: loginEmail,
    password: accessKey,
    emailVerified: true, // already proved via the code step
  });


  await profiles.updateOnboardingSession(sessionToken, { uid: userRecord.uid });

  return userRecord;
};

const sendCredentialsOnce = async ({ session, sessionToken, employeeID, accessKey }) => {
  if (session.credentialsEmailSent) return;

  await sendCredentialsEmail(session.codeSentTo, employeeID, accessKey, emailjsPrivateKey.value());
  await profiles.updateOnboardingSession(sessionToken, { credentialsEmailSent: true });
};

router.post("/create-account", async (req, res) => {
  const { sessionToken, accessKey, profile } = req.body || {};

  const session = await requireSession(
    sessionToken,
    (s) => s.codeVerified && s.employeeID,
    res,
    "Onboarding not complete. Start over."
  );
  if (!session) return;

  const employeeID = session.employeeID;
  const identifier = identifierFor(req, employeeID);

  if (await rejectIfLocked("create-account", identifier, res)) return;

  if (!accessKey || String(accessKey).length < 8) {
    await recordFailure("create-account", identifier, LIMITS["create-account"]);
    return res.status(400).json({ error: "Invalid access key." });
  }

  const loginEmail = profiles.loginEmailFor(employeeID);

  try {
    const userRecord = await getOrCreateAuthUser({ session, sessionToken, employeeID, loginEmail, accessKey });
    const customToken = await getAuth().createCustomToken(userRecord.uid);

    await profiles.profileDocRef(employeeID).set({
      ...(profile || {}),
      employeeID,
      email: session.codeSentTo,
      emailVerified: true,
    });

    await sendCredentialsOnce({ session, sessionToken, employeeID, accessKey });

    await profiles.deleteVerificationChallenge(employeeID);
    await profiles.deleteOnboardingSession(sessionToken);
    await clearAttempts("create-account", identifier);

    return res.json({ created: true, uid: userRecord.uid, customToken });
  } catch (err) {
    await recordFailure("create-account", identifier, LIMITS["create-account"]);

    if (err.code === "auth/email-already-exists") {
      return res.status(409).json({ error: "This employee ID is already registered." });
    }

    console.error("create-account failed:", err);
    return res.status(500).json({ error: "Failed to create account. Please try again." });
  }
});

module.exports = router;