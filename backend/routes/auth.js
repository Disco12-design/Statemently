const express = require("express");
const { getAuth } = require("firebase-admin/auth");

const {
  isLocked,
  recordFailure,
  clearAttempts,
} = require("../lib/rateLimiter");
const { firebaseWebApiKey } = require("../lib/config");
const { verifyPassword } = require("../lib/identityToolkit");
const { loginEmailFor } = require("../lib/profiles");

const router = express.Router();

const LOGIN_LIMIT = {
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
  lockoutMs: 15 * 60 * 1000,
};

// ---------- POST /auth/login ----------
// Verifies employeeID + accessKey server-side (so we control the brute-force
router.post("/login", async (req, res) => {
  const employeeID = String(req.body?.employeeID || "").trim();
  const accessKey = String(req.body?.accessKey || "");
  const identifier = `${req.ip}:${employeeID || "anon"}`;

  // Check if the login attempts for this identifier are currently locked
  const { locked, retryAfterSeconds } = await isLocked("login", identifier);
  if (locked) {
    return res
      .status(429)
      .json({
        error: "Too many attempts. Try again later.",
        retryAfterSeconds,
      });
  }

  // Basic validation: ensure both employeeID and accessKey are provided
  if (!employeeID || !accessKey) {
    await recordFailure("login", identifier, LOGIN_LIMIT);
    return res
      .status(400)
      .json({ error: "Invalid employee ID or access key." });
  }

  // Attempt to verify the user's password with Firebase Identity Toolkit
  const result = await verifyPassword(
    loginEmailFor(employeeID),
    accessKey,
    firebaseWebApiKey.value(),
  );

  // If the password verification failed, record the failure and return an error
  if (!result.ok) {
    await recordFailure("login", identifier, LOGIN_LIMIT);
    return res
      .status(401)
      .json({ error: "Invalid employee ID or access key." });
  }

  await clearAttempts("login", identifier);

  const customToken = await getAuth().createCustomToken(result.uid);
  return res.json({ customToken, employeeID });
});

module.exports = router;
