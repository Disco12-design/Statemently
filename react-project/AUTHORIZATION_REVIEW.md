# AUTHORIZATION SECURITY REVIEW
**Statemently Bank Statement Analysis Application**  
Review Date: September 2, 2026

---

## Executive Summary

This security review focused on **authorization** — meaning: once someone is logged in, what can they actually see, change, or access? The good news is that your app has **strong fundamentals**. Your Firestore rules are correctly implemented, routes are properly protected, and users cannot access each other's data. However, there are a few areas where improvements would make the system even more secure.

---

## What's Working Well ✅

### 1. Database Security Rules (Firestore) — Excellent
**What this means in plain English:** Your database has strong locks that prevent users from seeing other people's bank statements.

```
allow read, write: if request.auth != null && request.auth.uid == userId;
```

**Why this is good:**
- ✅ Only logged-in users (those with a real Firebase authentication token) can access any data
- ✅ Users can ONLY read/write their own data, verified by their unique user ID (`uid`)
- ✅ The system checks this on the server side (in Firebase), not in the browser — users cannot fake this
- ✅ Default rule blocks everything else (`allow read, write: if false;`) — safer than allowing-then-restricting

**Real-world example:** If you try to guess another employee's ID and use a Firebase query tool to fetch their statements, Firebase will reject it because your `uid` doesn't match theirs.

**Risk Level:** ✅ **Low** — This is implemented correctly.

---

### 2. Frontend Route Protection (Pages & Navigation) — Good
**What this means in plain English:** Protected pages (like Dashboard, History, Statement Reader) cannot be accessed by typing the URL directly when you're not logged in.

**How it works:**
- If you're NOT logged in: only `/login` is available; all other URLs redirect to login
- If you're in onboarding (new user): only `/profile` is available; all other URLs redirect to profile setup
- If you're fully logged in: you can access Dashboard, History, Reader, and Profile
- Unknown URLs redirect to Dashboard (the safe default page)

**Real-world example:** Someone logs out of the app. They try to type `example.com/history` directly into the browser to sneak a peek at transaction history. Instead, they're redirected to the login page.

**Risk Level:** ✅ **Low** — Route protection is working correctly.

---

### 3. Session Management — Secure
**What this means in plain English:** Once you log in, your active session is stored securely and expires automatically.

**How it works:**
- Sessions are stored in `sessionStorage` (cleared when browser closes) — NOT in `localStorage` (which persists)
- Sessions expire after **1 hour** of authentication
- On logout, the session is deleted from storage AND from Firebase
- Real authentication is always verified through Firebase (the server), not just checked in the browser

**Real-world example:**
- You log in and walk away from your computer for 2 hours
- Even if someone sits at your computer, they cannot use your session (it already expired)
- Or, your coworker logs out properly, and the next person who sits down sees a clean login screen

**Risk Level:** ✅ **Low** — Session management is implemented correctly.

---

### 4. Data Access Filtering — Correct
**What this means in plain English:** Every time the app reads or writes data, it explicitly filters by the current logged-in user's ID.

**Examples from the code:**
- `getHistory()` reads data for `user.uid` only
- `saveHistoryEntry()` requires authentication and saves to the current user's folder
- `deleteHistoryEntry()` deletes only from the current user's data
- `getProcessedTransactions()` reads only transactions from the current user's statements

**Real-world example:** Jane logs in. When she views her transaction history, the app queries: "Show me statements where the owner is Jane's ID." It never says "Show me all statements ever uploaded." This prevents accidentally displaying another user's data.

**Risk Level:** ✅ **Low** — Data filtering is implemented correctly.

---

### 5. Email Verification for New Accounts — Good Practice
**What this means in plain English:** When a new employee signs up, they must verify their email address before their account is fully created.

**How it works:**
- A 6-digit verification code is sent to the employee's email
- The code only works for 10 minutes
- The code is stored in memory (not in localStorage where it could be tampered with)
- Only after verification is the profile marked as `emailVerified: true`

**Real-world example:** Someone tries to sign up using a fake email address. They can't complete the process because they can't receive the verification code.

**Risk Level:** ✅ **Low** — Email verification is a good security practice.

---

### 6. No Admin/Special Role Features — Simplifies Security
**What this means in plain English:** Every user has the same permissions. There's no "admin" role that could be faked or bypassed.

**Real-world impact:** You don't have to worry about someone editing a browser setting to turn themselves into an admin.

**Risk Level:** ✅ **Low** — Simpler is better for security.

---

## Potential Issues Found ⚠️

### **ISSUE #1: Employee Profiles Stored in Browser Storage**

**What's happening:**  
Employee profiles are saved in the browser's `localStorage` with the key `statementlyProfiles`. This data persists even after closing the browser.

**Code location:** [src/services/auth.js](src/services/auth.js#L41-L48)

```javascript
const readProfiles = () => {
  return JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY)) || [];
};

const writeProfiles = (profiles) => {
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profiles));
};
```

**What this means in plain English:**  
Imagine storing employee IDs and email addresses in a public folder on your computer's desktop. Anyone who sits at your desk can read that file.

**Real-world example:**
1. John logs in on a shared office computer
2. The app saves his company's employee directory (all employee IDs and emails) in localStorage
3. John logs out and leaves
4. Later, Sarah sits at the same computer
5. Using browser developer tools (or any basic script), Sarah can see all the employee profiles John's login cached, including contact information

**Potential impact:**
- Leaks employee email addresses and IDs
- Could be used for phishing attacks or social engineering
- Could expose information about employees who shouldn't be known to this person

**Risk Level:** ⚠️ **Medium** — Data is exposed but only to someone with local access to the device.

---

**How to fix it:**

1. **Move profile data to `sessionStorage` instead of `localStorage`:**
   - Profiles would be cleared when the browser tab/window closes
   - Same functionality, but only for the current session

2. **Don't cache the entire profile list locally:**
   - Store only essential data (current logged-in user's own profile)
   - Fetch employee lookups from your backend only when needed (with permission checks)

3. **Add a data expiration time:**
   - Even if using sessionStorage, clear cached data after 30 minutes of inactivity

4. **Clear on logout:**
   - Explicitly clear `localStorage.removeItem(PROFILE_STORAGE_KEY)` when user logs out

**Suggested fix (simple):**
```javascript
// Change from localStorage to sessionStorage
const readProfiles = () => {
  return JSON.parse(sessionStorage.getItem(PROFILE_STORAGE_KEY)) || [];
};

const writeProfiles = (profiles) => {
  sessionStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profiles));
};

// Also clear in clearSession function:
export const clearSession = async () => {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(PROFILE_STORAGE_KEY);  // Add this line
  await signOut(firebaseAuth);
};
```

---

### **ISSUE #2: Shared Onboarding Access Key Could Be Compromised**

**What's happening:**  
All new employees use the same access key to sign up: `VITE_ONBOARDING_ACCESS_KEY` (currently `jameelv87@gmail.com`). This key is:
- Stored in your `.env` file (good)
- But passed to the browser as `import.meta.env.VITE_ONBOARDING_ACCESS_KEY` (accessible to anyone running the app)
- Used to verify: "Is this person allowed to create a new account?"

**Code location:** [src/pages/Login.jsx](src/pages/Login.jsx#L39-L48)

```javascript
if (accessKey.trim() !== getSharedOnboardingKey()) {
  // Reject: not the correct onboarding key
}
```

**What this means in plain English:**  
Imagine you have a single key that opens your front door, and you give it to one person. If anyone else finds out what that key is, they can also unlock your door. If the key gets leaked online, there's no way to revoke it — everyone who knows it can still use it.

**Real-world example:**
1. Someone finds this repository on GitHub (if it's public) or obtains the deployed app code
2. They search for `VITE_ONBOARDING_ACCESS_KEY` in the bundle
3. They find the value: `jameelv87@gmail.com`
4. They use it to create multiple fake employee accounts
5. They upload fake bank statements or access real employee data (if they guess employee IDs)

**Potential impact:**
- Unauthorized people can create new accounts in the system
- Could lead to data tampering, access to other users' statements
- No audit trail of who actually created the account vs. who has access

**Risk Level:** ⚠️ **Medium** — Risk depends on whether the code is public and how often the key is rotated.

---

**How to fix it:**

1. **Rotate the onboarding key regularly** (e.g., every 3 months):
   - Change `VITE_ONBOARDING_ACCESS_KEY` in your `.env` file
   - Update it on all deployed environments
   - Revoke the old key

2. **Use a server-side verification instead:**
   - Instead of checking the key in the browser, call your backend
   - The backend verifies: "Is this person in the employee directory with the correct key?"
   - The backend then returns permission to proceed
   - This way, the key never reaches the browser

3. **Generate individual keys per employee:**
   - Instead of one shared key, give each new hire a unique key (sent via email)
   - Unique keys are harder to guess and can be tracked
   - If one is leaked, only that employee is at risk

4. **Add rate limiting:**
   - After 5 failed attempts to sign up with the wrong key, block that IP for 15 minutes
   - Prevents attackers from guessing the key

**Suggested quick fix:**
- Change the key value in `.env` to something random and long:
  ```
  VITE_ONBOARDING_ACCESS_KEY=OnboardingKey_2026_Q3_RandomHex123456789
  ```
- Set a reminder to rotate this key every 3 months
- Document where to change it (in `.env`, in your deployment platform, etc.)

---

### **ISSUE #3: Session Token Uses Unsigned "Prototype" Signature**

**What's happening:**  
Your app creates a simple JWT token to store in the session, but it doesn't use a real signature:

```javascript
const createPrototypeJwt = (employeeID) => {
  const header = encodeBase64Url(JSON.stringify({ alg: "none", typ: "JWT" }));
  const payload = encodeBase64Url(...);
  return `${header}.${payload}.prototype`;  // <-- "prototype" instead of real signature
};
```

**What this means in plain English:**  
A real JWT is like a tamper-proof seal on a package. Your app is using a package with a fake sticker that says "sealed." Someone could open the package, change the contents, and put the fake sticker back on.

**Real-world example:**
1. An attacker opens browser developer tools
2. They find the session in `sessionStorage`
3. They decode the JWT and change the `employeeID` from "Alice" to "Bob"
4. They put it back in sessionStorage
5. Now, when they reload, the browser session thinks they are Bob
6. However, Firebase (the real gatekeeper) will reject them because their credentials don't match

**The Silver Lining:**
- Firebase authentication is real and server-side, so this attack **doesn't actually work**
- The fake token is only used to read the session info in the browser, not for authorization
- Real authorization checks always go through Firebase

**Potential impact:**
- Low impact because Firebase still validates the real authentication
- But it creates confusion and relies on Firefox validation as the only protection

**Risk Level:** ℹ️ **Low** (because Firebase validates on the backend) — But should be improved for best practices.

---

**How to fix it:**

1. **Use a real signed JWT:**
   ```javascript
   // Instead of creating your own JWT, let Firebase handle it
   // Or use a backend service to sign tokens with a secret key
   ```

2. **Or, remove the JWT entirely:**
   ```javascript
   // Just store the employeeID and expiration in sessionStorage
   const session = {
     user: {
       employeeID: profile.employeeID,
       email: profile.email,
       ...
     },
     expiresAt: Date.now() + 60 * 60 * 1000  // 1 hour
   };
   ```

3. **Verify expiration on every access:**
   ```javascript
   export const getSession = () => {
     const session = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY));
     if (!session || Date.now() > session.expiresAt) {
       clearSession();
       return null;
     }
     return session;
   };
   ```

---

### **ISSUE #4: No Firebase Storage Rules (If Used in Future)**

**What's happening:**  
Your app currently doesn't use Firebase Storage (no file uploads detected). However, if you add file uploads later, you'll need storage rules.

**What this means in plain English:**  
If you add file uploads without security rules, anyone with the storage URL could download anyone else's files.

**Potential future problem:**
```
// If someone uploads a PDF: example.com/storage/users/alice/statement.pdf
// And you don't have storage rules, someone could find the URL and download it
```

**Risk Level:** ⚠️ **Medium** (if you add file uploads) — Not a current issue.

---

**How to fix it (when you add file uploads):**

Add to a `storage.rules` file:
```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // Block everything by default
    match /{allPaths=**} {
      allow read, write: if false;
    }
    
    // Allow users to read/write only their own files
    match /users/{userId}/{allPaths=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

## Checklist Summary

| Check | Status | Notes |
|-------|--------|-------|
| **Firestore Rules** | ✅ Pass | Properly restricts by user ID |
| **Route Protection** | ✅ Pass | Unauthenticated users can't access protected pages |
| **Session Management** | ✅ Pass | Uses sessionStorage, 1-hour expiry |
| **Data Ownership Filtering** | ✅ Pass | All queries filter by current user ID |
| **Email Verification** | ✅ Pass | 10-minute expiration, code not stored long-term |
| **Admin Role Verification** | ✅ N/A | No admin roles (good!) |
| **Logout Cleanup** | ⚠️ Partial | Sessions cleared but localStorage profiles remain |
| **Browser Storage Security** | ⚠️ Warning | Employee profiles in localStorage (should be sessionStorage) |
| **API Key Rotation** | ⚠️ Warning | Onboarding key has no rotation policy |
| **JWT Signature** | ℹ️ Info | Using unsigned token (low risk due to Firebase) |
| **Storage Rules** | ⚠️ N/A | Not applicable yet; add when implementing uploads |

---

## Summary: What to Do

### **High Priority (Do First)**
1. **Move profile cache to sessionStorage** (Issue #1)
   - Effort: 10 minutes
   - Impact: Removes exposure of employee data on shared devices

### **Medium Priority (Do Soon)**
2. **Establish a key rotation policy** for `VITE_ONBOARDING_ACCESS_KEY` (Issue #2)
   - Effort: 5 minutes to document + quarterly rotations
   - Impact: Reduces risk of unauthorized account creation
   
3. **Clear localStorage explicitly on logout** (Issue #1)
   - Effort: 2 minutes
   - Impact: Extra safety for shared devices

### **Low Priority (Nice to Have)**
4. **Add storage rules before implementing file uploads** (Issue #4)
   - Effort: 15 minutes when you add uploads
   - Impact: Prevents unauthorized file access

### **Very Low Priority (Optional)**
5. **Use a properly signed JWT** (Issue #3)
   - Effort: 30 minutes
   - Impact: Better security architecture (current approach already works)

---

## Conclusion

Your app is **fundamentally secure**. The critical parts (Firestore rules, Firebase Auth, session management) are implemented correctly. Most users cannot access other users' data, and protected pages are properly gated.

The issues found are real but manageable:
- **Browser storage exposure** is only a risk on shared devices
- **Onboarding key compromise** requires someone to find and crack the key
- **Unsigned JWT** is mitigated by Firebase's real authentication

Address the high-priority items above, and your app will have strong authorization security. ✅

