require("dotenv").config();
const express = require("express");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const {
  isLocked,
  recordFailure,
  clearAttempts,
} = require("../lib/rateLimiter");
const { emailjsPrivateKey } = require("../lib/config");
const { sendVerificationEmail, sendCredentialsEmail } = require("../lib/email");
const profiles = require("../lib/profiles");

const router = express.Router();


const LIMITS = {
  "onboarding-key": {
    maxAttempts: 8,
    windowMs: 15 * 60 * 1000,
    lockoutMs: 30 * 60 * 1000,
  },
  "send-code": {
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000,
    lockoutMs: 30 * 60 * 1000,
  },
  "verify-code": {
    maxAttempts: 6,
    windowMs: 15 * 60 * 1000,
    lockoutMs: 30 * 60 * 1000,
  },
  "create-account": {
    maxAttempts: 10,
    windowMs: 15 * 60 * 1000,
    lockoutMs: 30 * 60 * 1000,
  },
};

const identifierFor = (req, employeeID) => `${req.ip}:${employeeID || "anon"}`;

// ---------- POST /onboarding/verify-key ----------
router.post("/verify-key", async (req, res) => {
  const key = String(req.body?.key || "").trim();
  const identifier = identifierFor(req);

  const { locked, retryAfterSeconds } = await isLocked(
    "onboarding-key",
    identifier,
  );
  if (locked) {
    return res.status(429).json({
      error: "Too many attempts. Try again later.",
      retryAfterSeconds,
    });
  }

  if (!key || key.length > 200) {
    await recordFailure("onboarding-key", identifier, LIMITS["onboarding-key"]);
    return res.status(400).json({ error: "Invalid onboarding key." });
  }

  const snap = await getFirestore().collection("onboardingKeys").doc(key).get();

  if (!snap.exists) {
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

  const { locked, retryAfterSeconds } = await isLocked("send-code", identifier);
  if (locked) {
    return res.status(429).json({
      error: "Too many attempts. Try again later.",
      retryAfterSeconds,
    });
  }

  const session = await profiles.getOnboardingSession(sessionToken);
  if (!session || !session.keyValidated) {
    await recordFailure("send-code", identifier, LIMITS["send-code"]);
    return res
      .status(401)
      .json({ error: "Onboarding session invalid or expired. Start over." });
  }

  if (!employeeID || !email) {
    return res
      .status(400)
      .json({ error: "employeeID and email are required." });
  }

  if (await profiles.employeeIDExists(employeeID)) {
    // Generic message - don't reveal existence directly either way.
    return res
      .status(400)
      .json({ error: "Unable to start verification for this employee ID." });
  }

  const code = profiles.generateVerificationCode();
  await profiles.storeVerificationCode(employeeID, code);
  await profiles.updateOnboardingSession(sessionToken, {
    employeeID,
    codeSentTo: email,
  });

  console.log(`[dev] verification code for ${employeeID}: ${code}`);

  await sendVerificationEmail(email, code, emailjsPrivateKey.value());

  await clearAttempts("send-code", identifier);
  return res.json({ sent: true });
});

// ---------- POST /onboarding/verify-code ----------
router.post("/verify-code", async (req, res) => {
  const { sessionToken, code } = req.body || {};

  const session = await profiles.getOnboardingSession(sessionToken);
  if (!session || !session.employeeID) {
    return res
      .status(401)
      .json({ error: "Onboarding session invalid or expired. Start over." });
  }

  const identifier = identifierFor(req, session.employeeID);

  const { locked, retryAfterSeconds } = await isLocked(
    "verify-code",
    identifier,
  );
  if (locked) {
    return res.status(429).json({
      error: "Too many attempts. Try again later.",
      retryAfterSeconds,
    });
  }

  const ok =
    code &&
    (await profiles.checkVerificationCode(
      session.employeeID,
      String(code).trim(),
    ));

  if (!ok) {
    await recordFailure("verify-code", identifier, LIMITS["verify-code"]);
    return res.status(400).json({ error: "Invalid or expired code." });
  }

  await clearAttempts("verify-code", identifier);
  await profiles.updateOnboardingSession(sessionToken, { codeVerified: true });
  return res.json({ verified: true });
});

// ---------- POST /onboarding/create-account ----------
router.post("/create-account", async (req, res) => {
  const { sessionToken, accessKey, profile } = req.body || {};

  const session = await profiles.getOnboardingSession(sessionToken);
  if (!session || !session.codeVerified || !session.employeeID) {
    return res
      .status(401)
      .json({ error: "Onboarding not complete. Start over." });
  }

  const employeeID = session.employeeID;
  const identifier = identifierFor(req, employeeID);

  const { locked, retryAfterSeconds } = await isLocked(
    "create-account",
    identifier,
  );
  if (locked) {
    return res.status(429).json({
      error: "Too many attempts. Try again later.",
      retryAfterSeconds,
    });
  }

  if (!accessKey || String(accessKey).length < 8) {
    await recordFailure("create-account", identifier, LIMITS["create-account"]);
    return res.status(400).json({ error: "Invalid access key." });
  }

  const loginEmail = profiles.loginEmailFor(employeeID);

  try {
    const userRecord = await getAuth().createUser({
      email: loginEmail,
      password: accessKey,
      emailVerified: true, // they already proved it via the code step
    });

    await profiles.profileDocRef(employeeID).set({
      ...(profile || {}),
      employeeID,
      email: session.codeSentTo,
      emailVerified: true,
      status: "pending",
      pendingCleanupAt: Date.now() + 60 * 60 * 1000,
    });

    await sendCredentialsEmail(
      session.codeSentTo,
      employeeID,
      accessKey,
      emailjsPrivateKey.value(),
    );

    await clearAttempts("create-account", identifier);

    const customToken = await getAuth().createCustomToken(userRecord.uid);

    return res.json({ created: true, uid: userRecord.uid, customToken });
  } catch (err) {
    await recordFailure("create-account", identifier, LIMITS["create-account"]);

    if (err.code === "auth/email-already-exists") {
      return res
        .status(409)
        .json({ error: "This employee ID is already registered." });
    }

    console.error("create-account failed:", err);
    return res.status(500).json({ error: "Failed to create account." });
  }
});

// ---------- POST /onboarding/cancel-setup ----------
router.post("/cancel-setup", async (req, res) => {
  const { sessionToken } = req.body || {};

  const session = await profiles.getOnboardingSession(sessionToken);
  if (!session || !session.employeeID) {
    return res.status(401).json({ error: "Invalid session." });
  }

  const employeeID = session.employeeID;
  const loginEmail = profiles.loginEmailFor(employeeID);

  try {
    const userRecord = await getAuth().getUserByEmail(loginEmail).catch(() => null);
    if (userRecord) {
      await getAuth().deleteUser(userRecord.uid);
    }
    await profiles.profileDocRef(employeeID).delete();
    await profiles.deleteVerificationChallenge(employeeID);
    await profiles.deleteOnboardingSession(sessionToken);

    return res.json({ cancelled: true });
  } catch (err) {
    console.error("cancel-setup failed:", err);
    return res.status(500).json({ error: "Failed to cancel setup." });
  }
});

// ---------- POST /onboarding/finish-setup ----------
router.post("/finish-setup", async (req, res) => {
  const { sessionToken, profile } = req.body || {};

  const session = await profiles.getOnboardingSession(sessionToken);
  if (!session || !session.codeVerified || !session.employeeID) {
    return res
      .status(401)
      .json({ error: "Onboarding session invalid or expired." });
  }

  const employeeID = session.employeeID;

  try {
    const FieldValue = require("firebase-admin/firestore").FieldValue;
    
    await profiles.profileDocRef(employeeID).update({
      ...(profile || {}),
      employeeID,
      email: session.codeSentTo,
      emailVerified: true,
      name: (profile && profile.name) || employeeID,
      status: "active",
      pendingCleanupAt: FieldValue.delete(),
    });

    await profiles.deleteVerificationChallenge(employeeID);
    await profiles.deleteOnboardingSession(sessionToken);

    return res.json({ finished: true });
  } catch (err) {
    console.error("finish-setup failed:", err);
    return res.status(500).json({ error: "Failed to finish setup." });
  }
});

module.exports = router;
