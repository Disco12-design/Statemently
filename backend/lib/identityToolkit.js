
const EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const SIGN_IN_URL = EMULATOR_HOST
  ? `http://${EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`
  : "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";

/**
 * @returns {{ok:true, uid:string} | {ok:false, reason:string}}
 */
 
// Verifies the password for the given email using Firebase Identity Toolkit. Returns an object indicating success or failure.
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