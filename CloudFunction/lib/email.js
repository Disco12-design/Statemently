
const { EMAILJS } = require("./config");

const EMAILJS_SEND_URL = "https://api.emailjs.com/api/v1.0/email/send";

const send = async ({ templateId, params, privateKey }) => {
  // Set SKIP_EMAIL_SEND=true in your .env while testing, so you don't need
  // real EmailJS credentials yet - the code still gets logged in
  // routes/onboarding.js either way.
  if (process.env.SKIP_EMAIL_SEND === "true") {
    console.log(`[dev] would send template ${templateId} with params:`, params);
    return;
  }

  const response = await fetch(EMAILJS_SEND_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: EMAILJS.serviceId,
      template_id: templateId,
      user_id: EMAILJS.publicKey,
      accessToken: privateKey, // required server-side, bypasses the origin check
      template_params: params,
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`EmailJS send failed (${response.status}): ${text}`);
  }
};

const sendVerificationEmail = (toEmail, code, privateKey) =>
  send({
    templateId: EMAILJS.templateId,
    params: { to_email: toEmail, code },
    privateKey,
  });

const sendCredentialsEmail = (toEmail, employeeID, accessKey, privateKey) =>
  send({
    templateId: EMAILJS.credentialsTemplateId,
    params: { to_email: toEmail, employee_id: employeeID, access_key: accessKey },
    privateKey,
  });

module.exports = { sendVerificationEmail, sendCredentialsEmail };