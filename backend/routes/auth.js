
const express = require("express");
const { getAuth } = require("firebase-admin/auth");

const { isLocked, recordFailure, clearAttempts } = require("../lib/rateLimiter");
const { firebaseWebApiKey } = require("../lib/config");
const { verifyPassword } = require("../lib/identityToolkit");
const { loginEmailFor } = require("../lib/profiles");

const router = express.Router();

const LOGIN_LIMIT = { maxAttempts: 5, windowMs: 15 * 60 * 1000, lockoutMs: 15 * 60 * 1000 };

// ---------- POST /auth/login ----------
// Verifies employeeID + accessKey server-side (so we control the brute-force
// budget), then mints a Firebase custom token for the client to sign in
// with via signInWithCustomToken(). The client's resulting session behaves
// exactly like a normal Firebase Auth session.
router.post("/login", async (req, res) => {
  const employeeID = String(req.body?.employeeID || "").trim();
  const accessKey = String(req.body?.accessKey || "");
  const identifier = `${req.ip}:${employeeID || "anon"}`;

  const { locked, retryAfterSeconds } = await isLocked("login", identifier);
  if (locked) {
    return res.status(429).json({ error: "Too many attempts. Try again later.", retryAfterSeconds });
  }

  if (!employeeID || !accessKey) {
    await recordFailure("login", identifier, LOGIN_LIMIT);
    return res.status(400).json({ error: "Invalid employee ID or access key." });
  }

  const result = await verifyPassword(loginEmailFor(employeeID), accessKey, firebaseWebApiKey.value());

  if (!result.ok) {
    await recordFailure("login", identifier, LOGIN_LIMIT);
    // Always the same generic message - never reveal "no such account"
    // vs "wrong password", that distinction is exactly what an
    // enumeration attack is looking for.
    return res.status(401).json({ error: "Invalid employee ID or access key." });
  }

  await clearAttempts("login", identifier);

  const customToken = await getAuth().createCustomToken(result.uid);
  return res.json({ customToken, employeeID });
});

module.exports = router;