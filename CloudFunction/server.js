require("dotenv").config(); // reads functions/.env when running locally; does nothing when deployed

const fs = require("fs");
const path = require("path");
const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp, cert } = require("firebase-admin/app");
const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

const { firebaseWebApiKey, emailjsPrivateKey } = require("./lib/config");
const onboardingRoutes = require("./routes/onboarding");
const authRoutes = require("./routes/auth");

// Locally, Admin SDK needs explicit credentials — a downloaded service
// account key. When deployed, Cloud Functions provides credentials
// automatically, so we skip this and call initializeApp() with no args.
const serviceAccountPath = path.join(__dirname, "serviceAccountKey.json");
if (fs.existsSync(serviceAccountPath)) {
  console.log(`Found serviceAccountKey.json at ${serviceAccountPath} — using it for Admin SDK credentials.`);
  initializeApp({ credential: cert(require(serviceAccountPath)) });
} else {
  console.log(`No serviceAccountKey.json found at ${serviceAccountPath} — falling back to default credentials (this only works when deployed, not locally).`);
  initializeApp();
}

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

// Coarse, per-instance IP throttle as a first line of defense in front of
// the fine-grained, Firestore-backed per-identifier lockouts inside each
// route (lib/rateLimiter.js). This one resets if a function instance
// recycles, so it is NOT the authoritative protection - just cheap extra
// friction against fast automated hammering from a single IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Try again later." },
});

app.get("/test", (req, res) => {
  res.json({
    success: true,
    message: "Statemently Cloud Function is working!",
  });
});

app.post("/test", (req, res) => {
  res.json({
    success: true,
    received: req.body,
  });
});

app.use("/onboarding", authLimiter, onboardingRoutes);
app.use("/auth", authLimiter, authRoutes);

// Secrets must be declared here so the Cloud Function has access to them
// at runtime - lib/config.js just holds the references.
exports.api = onRequest({ secrets: [firebaseWebApiKey, emailjsPrivateKey] }, app);

if (require.main === module) {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`Local test server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/test`);
  });
}