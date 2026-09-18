const { getFirestore, FieldValue } = require("firebase-admin/firestore");

// Firestore collection used purely for rate-limit bookkeeping.
// Doc id = `${type}:${identifier}` e.g. "login:203.0.113.4:emp-042"
const RATE_LIMITS_COLLECTION = "rateLimits";

const db = () => getFirestore();

/**
 * Checks whether a given (type, identifier) pair is currently locked out.
 * Does NOT increment anything — call this first, before doing the
 * expensive/sensitive work (hitting Identity Toolkit, checking a code, etc).
 */
const isLocked = async (type, identifier) => {
  const ref = db().collection(RATE_LIMITS_COLLECTION).doc(`${type}:${identifier}`);
  const snap = await ref.get();
  if (!snap.exists) return { locked: false };

  const data = snap.data();
  const now = Date.now();

  if (data.lockedUntil && data.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.ceil((data.lockedUntil - now) / 1000),
    };
  }

  return { locked: false };
};

/**
 * Call this after a FAILED attempt. Increments the failure count within a
 * rolling window; once the count exceeds maxAttempts, locks the identifier
 * out for lockoutMs. Uses a transaction so concurrent requests can't race
 * past the limit.
 *
 * @param {string} type - e.g. "onboarding-key", "verification-code", "login"
 * @param {string} identifier - e.g. `${req.ip}:${employeeID}`
 * @param {{maxAttempts:number, windowMs:number, lockoutMs:number}} opts
 */
const recordFailure = async (type, identifier, opts) => {
  const { maxAttempts, windowMs, lockoutMs } = opts;
  const ref = db().collection(RATE_LIMITS_COLLECTION).doc(`${type}:${identifier}`);

  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();

    if (!snap.exists) {
      tx.set(ref, { count: 1, windowStart: now, lockedUntil: null, updatedAt: FieldValue.serverTimestamp() });
      return;
    }

    const data = snap.data();
    const windowExpired = !data.windowStart || now - data.windowStart > windowMs;

    const nextCount = windowExpired ? 1 : (data.count || 0) + 1;
    const nextWindowStart = windowExpired ? now : data.windowStart;
    const shouldLock = nextCount > maxAttempts;

    tx.set(ref, {
      count: nextCount,
      windowStart: nextWindowStart,
      lockedUntil: shouldLock ? now + lockoutMs : data.lockedUntil || null,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
};

/** Call this after a SUCCESSFUL attempt to wipe the failure history. */
const clearAttempts = async (type, identifier) => {
  const ref = db().collection(RATE_LIMITS_COLLECTION).doc(`${type}:${identifier}`);
  await ref.delete().catch(() => {}); // fine if it never existed
};

module.exports = { isLocked, recordFailure, clearAttempts };