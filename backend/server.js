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

// Initialize Firebase Admin SDK with service account key if available, otherwise use default credentials.
const serviceAccountPath = path.join(__dirname, "serviceAccountKey.json");
if (fs.existsSync(serviceAccountPath)) {
  console.log(
    `Found serviceAccountKey.json at ${serviceAccountPath} — using it for Admin SDK credentials.`,
  );
  initializeApp({ credential: cert(require(serviceAccountPath)) });
} else {
  console.log(
    `No serviceAccountKey.json found at ${serviceAccountPath} — falling back to default credentials (this only works when deployed, not locally).`,
  );
  initializeApp();
}

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

// Coarse, per-instance IP throttle as a first line of defense in front of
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

exports.api = onRequest(
  { secrets: [firebaseWebApiKey, emailjsPrivateKey] },
  app,
);

const { onSchedule } = require("firebase-functions/v2/scheduler");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

exports.cleanupAbandonedAccounts = onSchedule("every 1 hours", async (event) => {
  const db = getFirestore();
  const auth = getAuth();
  
  const now = Date.now();
  const snapshot = await db.collection("profiles")
    .where("pendingCleanupAt", "<=", now)
    .get();

  for (const doc of snapshot.docs) {
    const employeeID = doc.data().employeeID || doc.id;
    // By convention in profiles.js, doc.id is the login email.
    const email = doc.id; 

    try {
      const userRecord = await auth.getUserByEmail(email);
      await auth.deleteUser(userRecord.uid);
      console.log(`Deleted abandoned auth user for ${employeeID}`);
    } catch (err) {
      if (err.code !== "auth/user-not-found") {
        console.error(`Error deleting auth user for ${employeeID}:`, err);
      }
    }
    
    await doc.ref.delete();
    console.log(`Deleted abandoned profile doc for ${employeeID}`);
  }
});

if (require.main === module) {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`Local test server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/test`);
  });
}
