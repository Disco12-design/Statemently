const { getFirestore, FieldValue } = require("firebase-admin/firestore");

const COLLECTION = "rateLimits";

const getRef = (type, identifier) =>
  getFirestore().collection(COLLECTION).doc(`${type}:${identifier}`);

const toSeconds = (ms) => Math.ceil(ms / 1000);

// Validates the rate limiter options, ensuring they are positive numbers.
const validateOptions = ({ maxAttempts, windowMs, lockoutMs }) => {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new Error("maxAttempts must be a positive integer");
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error("windowMs must be greater than 0");
  }
  if (!Number.isFinite(lockoutMs) || lockoutMs <= 0) {
    throw new Error("lockoutMs must be greater than 0");
  }
};

// Determines the lock status based on the current time and the stored lock information.
const getLockStatus = (data, now) =>
  data?.lockedUntil > now
    ? { locked: true, retryAfterSeconds: toSeconds(data.lockedUntil - now) }
    : { locked: false };

// Computes the next state of the rate limiter, updating the count, window start, and lock status.

const computeNextState = (data, now, { maxAttempts, windowMs, lockoutMs }) => {
  const windowExpired = !data?.windowStart || now - data.windowStart > windowMs;
  const count = windowExpired ? 1 : (data.count || 0) + 1;
  const locked = count > maxAttempts;

  // expiresAt is set to the later of: lockout expiration or window expiration
  // This ensures the document is kept as long as it's needed
  const lockoutExpiry = locked ? now + lockoutMs : now + windowMs;
  const expiresAt = Math.max(lockoutExpiry, windowExpired ? now + windowMs : (data?.expiresAt || now + windowMs));

  return {
    count,
    windowStart: windowExpired ? now : data.windowStart,
    lockedUntil: locked ? now + lockoutMs : null,
    locked,
    expiresAt,
  };
};

// Increments the attempt counter for the given identifier, respecting the lock if specified.
const incrementAttempts = (type, identifier, opts, { respectLock }) => {
  validateOptions(opts);
  const ref = getRef(type, identifier);

  // Start a Firestore transaction to safely increment the attempt counter.
  return getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : null;
    const now = Date.now();

    if (respectLock) {
      const lock = getLockStatus(data, now);
      if (lock.locked) return lock;
    }

    const { count, windowStart, lockedUntil, locked, expiresAt } = computeNextState(data, now, opts);

    tx.set(ref, {
      count,
      windowStart,
      lockedUntil,
      expiresAt,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return locked
      ? { locked, count, remainingAttempts: 0, retryAfterSeconds: toSeconds(opts.lockoutMs) }
      : { locked, count, remainingAttempts: opts.maxAttempts - count };
  });
};

// Checks if the given identifier is currently locked.
const isLocked = async (type, identifier) => {
  const snap = await getRef(type, identifier).get();
  return getLockStatus(snap.exists ? snap.data() : null, Date.now());
};

// Reserves an attempt for the given identifier, respecting the lock status. Returns whether the attempt is allowed.
const reserveAttempt = async (type, identifier, opts) => {
  const result = await incrementAttempts(type, identifier, opts, { respectLock: true });
  return { allowed: !result.locked, ...result };
};


// Records a failed attempt for the given identifier, ignoring any existing lock.
const recordFailure = (type, identifier, opts) =>
  incrementAttempts(type, identifier, opts, { respectLock: false });

// Clears all attempts for the given identifier, effectively resetting the rate limiter.
const clearAttempts = async (type, identifier) => {
  try {
    await getRef(type, identifier).delete();
  } catch (error) {
    console.error(`Failed to clear rate limit for ${type}:${identifier}`, error);
  }
};

module.exports = { isLocked, recordFailure, clearAttempts };