# Security Test Cases — Firebase Authentication Hardening

**Last Updated:** September 4, 2026  
**Scope:** Verify all security fixes for Firebase token-based authentication

---

## Test Setup

Before running tests:

1. **Deploy changes** to staging environment
2. **Have two test Firebase accounts ready:**
   - Account A: `testuser_a@login.statemently.local` (for normal operations)
   - Account B: `testuser_b@login.statemently.local` (for revocation tests)
3. **Have Firebase Admin SDK access** to disable accounts and check token state
4. **Have browser DevTools** available to inspect network traffic and localStorage

---

## Security Tests

### TEST 1: Login succeeds with valid Firebase credentials, ignores personalAccessKey

**Objective:** Verify that Firebase Auth (not personalAccessKey) is the sole auth mechanism

**Steps:**
1. Navigate to login page
2. Enter Employee ID: `testuser_a`
3. Enter Access Key: (the correct one)
4. Click Login
5. Verify: Dashboard loads successfully

**Expected Result:** ✅ Login succeeds

**Security Check:**
- Open DevTools → Application → Session Storage
- Verify `statementlyProfiles` does NOT contain `personalAccessKey` field
- Only `employeeID`, `email`, `name`, `emailVerified` should be present

---

### TEST 2: Login fails when personalAccessKey is wrong (Firebase token verification)

**Objective:** Verify that Firefox Auth rejects incorrect credentials, regardless of other data

**Steps:**
1. Navigate to login page
2. Enter Employee ID: `testuser_a`
3. Enter Access Key: `STA-WRONGKEY1234567890AB`
4. Click Login
5. Verify: Error message "Invalid employee ID or access key" appears

**Expected Result:** ✅ Login fails with 401 error from Firebase

**Security Check:**
- Firebase Auth should reject the credentials at the `/signInWithPassword` endpoint
- No user session should be created
- Network tab shows: `400 Bad Request` from Firebase

---

### TEST 3: Access key is NOT sent to client after signup

**Objective:** Verify the access key is only sent via email, never stored on client

**Steps:**
1. Open browser DevTools
2. Navigate to Profile setup (onboarding)
3. Complete signup flow: username → email verification → finish
4. After "Finish setup" button, check Session Storage

**Expected Result:** ✅ No personalAccessKey field in sessionStorage

**Security Check:**
- Open DevTools → Application → Session Storage → `statementlyProfiles`
- Confirm array of profiles does NOT include `personalAccessKey` for any profile
- Only `email`, `employeeID`, `name`, `emailVerified` present

**Also Verify:**
- Email was sent (check test mailbox)
- Email contains the access key (this is the ONLY place key is stored)

---

### TEST 4: Logout clears session and revokes Firebase token

**Objective:** Verify logout is explicit and revokes Firebase refresh token

**Steps:**
1. Log in as `testuser_a`
2. Open DevTools → Network tab
3. Click Logout
4. Verify: Redirected to login page

**Expected Result:** ✅ Session cleared, user logged out

**Security Check:**
- Session Storage: `statementlySession` and `statementlyProfiles` both removed ✅
- Firebase Auth state: `firebaseAuth.currentUser` should be `null` ✅
- Network tab: `signOut` call made to Firebase ✅
- Refresh token: Invalidated by Firebase backend

---

### TEST 5: Session invalid if Firebase user is deleted

**Objective:** Verify that deleting Firebase account prevents access, even with valid session storage

**Steps:**
1. Log in as `testuser_a`
2. **In Firebase Console:** Go to Authentication → Select user → Delete account
3. Still in app: Refresh the page
4. Try to access any protected route (e.g., `/dashboard`)

**Expected Result:** ✅ User is logged out, redirected to login page

**Security Check:**
- `getSession()` function detects Firebase auth state is invalid
- Session is automatically cleared
- Firestore queries fail (rules check `request.auth.uid`)

---

### TEST 6: Token expiry is handled on API calls

**Objective:** Verify that expired tokens are detected before Firestore operations

**Steps:**
1. Log in as `testuser_a` to establish session
2. **In Firebase Console:**
   - Go to Authentication → Test in Simulator → Clear local state
   - This simulates token expiry
3. In app: Try to read statements (e.g., `/history`)
4. Watch Network tab

**Expected Result:** ✅ Firestore query fails with `PERMISSION_DENIED` (401)

**Security Check:**
- Firestore rules check `request.auth != null` → request has no auth token
- Query fails before any data is exposed
- App handles error gracefully (shows error message or prompts re-login)

---

### TEST 7: Firestore rules reject unauthorized access

**Objective:** Verify rules check both auth state AND uid ownership

**Steps:**
1. **In Firebase Console:** Open Firestore Rules Simulator
2. Simulate a read to `/users/DIFFERENT_UID/statements/xyz`
3. Set `request.auth.uid` to `testuser_a`
4. Set `request.auth` to non-null (simulating valid token)
5. Run simulator

**Expected Result:** ✅ Request denied with "Permission denied" message

**Security Check:**
- Rules evaluation output: `DENY`
- Reason: `request.auth.uid == userId` evaluates to false

---

### TEST 8: Cannot access other user's data even with valid token

**Objective:** End-to-end test that valid Firebase token for User A cannot access User B's data

**Approach (automated test in Jest/Vitest):**

```javascript
// PSEUDO-CODE for automated testing
describe("Security: Multi-tenant data isolation", () => {
  it("User A cannot query User B's statements", async () => {
    // Authenticate as User A
    const userAToken = await getIdToken(userA);
    
    // Try to query User B's data
    const ref = doc(firebaseDB, "users", userB.uid, "statements", "statement1");
    const query = await getDoc(ref);
    
    // Should fail with PERMISSION_DENIED
    expect(query.exists()).toBe(false);
  });

  it("Firestore rules prevent cross-user access at engine level", async () => {
    // Even if User A somehow knew User B's statement ID,
    // Firestore rules would reject it
    const userAAuth = userA; // Logged in as A
    const userBDataPath = `users/${userB.uid}/statements/xyz`;
    
    // Attempt read
    const userBRef = doc(firebaseDB, userBDataPath);
    await expect(getDoc(userBRef)).rejects.toThrow("PERMISSION_DENIED");
  });
});
```

---

### TEST 9: No personalAccessKey validation in auth flow

**Objective:** Verify `findProfile()` no longer validates access key

**Steps:**
1. Create a test: Call `findProfile(employeeID)` with correct ID but no key parameter
2. Verify it returns the profile (not rejecting due to missing key)

**Expected Result:** ✅ Function signature accepts only `employeeID`, not `personalAccessKey`

**Code Check:**
- Navigate to [src/services/auth.js](src/services/auth.js#L33-L39)
- Verify `findProfile` signature: `findProfile(employeeID)` only
- Verify it does NOT check `profile.personalAccessKey`

---

### TEST 10: Credentials email contains access key (for user reference only)

**Objective:** Verify email contains access key for user's records (not for auth)

**Steps:**
1. Complete signup flow
2. Check email inbox for credentials email
3. Verify email contains: Employee ID + Access Key

**Expected Result:** ✅ Email has credentials for user to save

**Security Check:**
- Email is the ONLY place key appears after signup
- Key is NOT in browser storage
- Key is NOT in Firestore
- Key is NOT in network traffic

---

## Security Regression Tests

Run these tests on every deployment:

### REGRESSION-1: Session storage doesn't contain personalAccessKey
```
FOR each profile in sessionStorage['statementlyProfiles']:
  ASSERT profile.personalAccessKey == undefined
  ASSERT profile.personalAccessKey == null
```

### REGRESSION-2: Firestore rules enforce uid ownership
```
FOR each Firestore path:
  SIMULATE unauthorized uid
  ASSERT rules deny access
```

### REGRESSION-3: Token refresh on page reload
```
1. Log in
2. Refresh page
3. ASSERT firebaseAuth.currentUser is restored
4. ASSERT session is valid
```

### REGRESSION-4: Logout clears all state
```
1. Log in
2. Click logout
3. ASSERT sessionStorage is empty
4. ASSERT firebaseAuth.currentUser is null
5. ASSERT redirected to /login
```

---

## Security Audit Checklist

Before marking this complete, verify:

- [ ] No plaintext personalAccessKey stored in sessionStorage
- [ ] No personalAccessKey in network requests (Network tab inspection)
- [ ] Firestore rules check `request.auth.uid` for all paths
- [ ] `clearSession()` calls `signOut(firebaseAuth)` to revoke tokens
- [ ] `authenticateEmployee()` returns profile without personalAccessKey
- [ ] Profile signup doesn't save personalAccessKey to sessionStorage
- [ ] Deleted Firebase accounts cannot access data
- [ ] Token expiry is gracefully handled (user redirected to login)
- [ ] Cross-user data access is prevented by Firestore rules
- [ ] All references to `personalAccessKey` in auth checks are removed

---

## Deployment Notes

1. **Coordinate with Firebase:**
   - Ensure Firebase Console security settings allow token revocation
   - Verify ID token expires in ≤ 1 hour (default is 3600 seconds)

2. **Monitor Logs:**
   - Watch Firestore audit logs for PERMISSION_DENIED errors
   - Expected: Zero attempts to access other users' data

3. **User Communication:**
   - Inform users: "Your access key is no longer needed after initial login"
   - Access key is stored in their email only
   - If lost, user can reset password to get new key

4. **Rollback Plan:**
   - If issues arise, simply revert changes to keep old auth
   - Old sessions will continue to work (they have Firebase tokens)
   - New sessions will use Firebase tokens (no personalAccessKey needed)
