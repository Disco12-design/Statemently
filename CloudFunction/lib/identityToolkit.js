// Admin SDK has no "check this password" method - the only way to verify a
// password server-side is the Identity Toolkit REST API. On success we mint
// a custom token with the Admin SDK instead of returning Google's own
// tokens, so the client's session behaves exactly like it does today.

// When the Auth emulator is running, FIREBASE_AUTH_EMULATOR_HOST is set
// automatically (e.g. "127.0.0.1:9099") and the emulator serves its own
// copy of this endpoint. Without this, local logins would try to hit real
// Google servers and fail against emulator-only users.
const EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const SIGN_IN_URL = EMULATOR_HOST
  ? `http://${EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`
  : "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";

/**
 * @returns {{ok:true, uid:string} | {ok:false, reason:string}}
 * reason is for server-side logging only - never forward it to the client.
 */
const verifyPassword = async (email, password, apiKey) => {
  const response = await fetch(`${SIGN_IN_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });

  const data = await response.json();

  if (!response.ok) {
    return { ok: false, reason: data?.error?.message || "UNKNOWN_ERROR" };
  }

  return { ok: true, uid: data.localId };
};

module.exports = { verifyPassword };