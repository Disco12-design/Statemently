
const { defineSecret } = require("firebase-functions/params");
const firebaseWebApiKey = defineSecret("FIREBASE_WEB_API_KEY");

const EMAILJS = {
  serviceId: process.env.EMAILJS_SERVICE_ID || "",
  templateId: process.env.EMAILJS_TEMPLATE_ID || "",
  credentialsTemplateId: process.env.EMAILJS_CREDENTIALS_TEMPLATE_ID || "",
  publicKey: process.env.EMAILJS_PUBLIC_KEY || "",
};


const emailjsPrivateKey = { value: () => process.env.EMAILJS_PRIVATE_KEY || "" };

module.exports = { firebaseWebApiKey, emailjsPrivateKey, EMAILJS };