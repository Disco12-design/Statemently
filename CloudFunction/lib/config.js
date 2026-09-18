const { defineSecret } = require("firebase-functions/params");

// Set these with:
//   firebase functions:secrets:set FIREBASE_WEB_API_KEY
//   firebase functions:secrets:set EMAILJS_PRIVATE_KEY
// (Find the Web API key in Firebase Console -> Project Settings -> General.
//  Find/enable the EmailJS private key under EmailJS -> Account -> Security,
//  "Enable Private Key" -- required to call their API from a server instead
//  of a browser origin.)
const firebaseWebApiKey = defineSecret("FIREBASE_WEB_API_KEY");
const emailjsPrivateKey = defineSecret("EMAILJS_PRIVATE_KEY");

// Non-secret config can just be plain env vars set in .env / firebase.json
const EMAILJS = {
  serviceId: process.env.EMAILJS_SERVICE_ID || "",
  templateId: process.env.EMAILJS_TEMPLATE_ID || "",
  credentialsTemplateId: process.env.EMAILJS_CREDENTIALS_TEMPLATE_ID || "",
  publicKey: process.env.EMAILJS_PUBLIC_KEY || "",
};

module.exports = { firebaseWebApiKey, emailjsPrivateKey, EMAILJS };