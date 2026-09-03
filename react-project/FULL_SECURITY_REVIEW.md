# FULL SECURITY REVIEW — Statemently Bank Statement Analysis App

**Review Date:** September 2, 2026  
**Scope:** Complete codebase security assessment across all 8 categories

---

## What's Working Well ✅
     
Before diving into issues, here's what your app is doing RIGHT:

### Authentication & Sessions
- **Email verification for new accounts** — Users must confirm their email with a 6-digit code before gaining access
- **Session expiration** — Sessions automatically expire after 1 hour, protecting shared devices
- **Session storage (not localStorage)** — Session data is cleared when the browser closes
- **Logout clears everything** — Both Firebase and local browser storage are cleared on logout

### Authorization & Data Access
- **Firestore security rules are correctly written** — Users can only read/write their own statements and transactions
- **Server-side enforcement** — Authorization rules are checked on Firebase's servers, not in the browser
- **Consistent data filtering** — Every database query explicitly filters by `user.uid` (the logged-in user's ID)
- **No admin role escalation** — All users have identical permissions, eliminating privilege abuse risks
- **Storage rules are correct** — Users can only access files in their own `/users/{userId}/` folder

### File Handling
- **PDF-only uploads** — The system restricts uploads to PDF files only via the `accept="application/pdf"` attribute
- **Supported bank parsers** — Explicit support for FNB, Capitec, Standard Bank, Absa, and Nedbank, reducing parsing errors

### Code Quality
- **Input trimming** — Employee IDs and emails are trimmed before use
- **Type safety in Firestore** — Data fields are explicitly cast to correct types and size-limited (e.g., fileName max 255 chars, previewText max 4000 chars)
- **Error handling** — Bank analyzers include safety checks for invalid text input

---

## Issues Found 🚨

### CATEGORY 1: AUTHENTICATION

---

#### **ISSUE 1A: Shared Onboarding Access Key Exposed to Browser**

**What the problem is (in everyday English):**  
All new employees use the same password to create an account: currently `jameelv87@gmail.com`. This key is stored in your `.env` file (safe), but when the app runs in the browser, anyone can read it by opening the browser's developer console and typing:
```javascript
import.meta.env.VITE_ONBOARDING_ACCESS_KEY
```
If this key leaks (GitHub, email, shared computer), anyone can create fake employee accounts.

**Real-world example:**  
1. A competitor finds your GitHub repository or gets your `.env` file from a disgruntled employee
2. They see the key is `jameelv87@gmail.com`
3. They create 100 fake employee accounts
4. They upload false bank statements or access real employees' data
5. Your system has no way to know these are fake accounts — they all look legitimate

**Where it's used:**  
[src/pages/Login.jsx](src/pages/Login.jsx#L38) — Compares user input against `getSharedOnboardingKey()`  
[src/services/auth.js](src/services/auth.js#L32) — Key is read from environment

**Risk Level:** 🔴 **HIGH**

**Why it's a problem:**
- One leaked key = entire system compromised
- No way to revoke the key without redeploying
- No audit trail of who actually created which account

**How to fix it:**

1. **Rotate the key every 3 months** (as documented in SECURITY_NOTES.md — follow that plan)
2. **Use individual keys per employee** instead of one shared key:
   - Generate a unique onboarding code for each new hire (e.g., `ONBOARD_2026_ALICE_abc123`)
   - Send via email, not in the app code
   - Mark it as "used" after first signup so it can't be reused
3. **Move onboarding verification to your backend (best solution)**:
   - Instead of checking the key in the browser, call your own server
   - Server checks an employee database or a pre-generated list
   - Browser never sees the key
4. **Add rate limiting**:
   - After 5 failed signup attempts in 1 hour, block that IP for 15 minutes
   - Makes brute-force attacks harder

---

#### **ISSUE 1B: Access Key (Password) Has No Complexity Requirements**

**What the problem is:**  
When a new employee creates an account, the app generates a "personal access key" at random. This key is used as their password:
```javascript
export const generatePersonalAccessKey = () =>
  `STA-${generateRandomHex(6).toUpperCase()}`; // e.g., "STA-A1B2C3"
```

This creates 8-character keys (3 chars `STA-` + 6 hex digits). While random, an 8-character password is on the weak side for a financial app. Someone with access to a compromised employee's device could potentially brute-force it.

**Real-world example:**  
1. An employee's laptop is stolen
2. Thief connects to your app from the coffee shop
3. They try common passwords and 8-character brute force attempts
4. After 1,000 attempts, they guess the employee's key
5. They access that employee's bank statements

**Where it's used:**  
[src/services/auth.js](src/services/auth.js#L113-L114) — Key is generated and used as Firebase password

**Risk Level:** 🟡 **MEDIUM**

**Why it's a problem:**
- Short password = easier to guess
- No enforcement of strong passwords for existing users
- Firebase auth allows weak passwords (security depends on the client, not the server)

**How to fix it:**

1. **Increase key length**:
   ```javascript
   export const generatePersonalAccessKey = () =>
     `STA-${generateRandomHex(12).toUpperCase()}`; // 16 characters instead of 8
   ```

2. **Add password complexity rules** if users can set their own passwords (not applicable now, but consider for future):
   - Minimum 12 characters
   - Mix of uppercase, lowercase, numbers, and special characters

3. **Use Firebase password authentication** with its built-in complexity checks (or switch to stronger auth method like Google OAuth)

---

#### **ISSUE 1C: No Failed Login Attempt Limit**

**What the problem is:**  
There's no protection against someone trying to guess an employee's ID and access key repeatedly. After 1,000 wrong attempts, they might get lucky.

**Real-world example:**  
A disgruntled employee tries to access their coworker's account:
- They know the coworker's name is "alice"
- They use automated tools to try: `alice` + thousands of random keys
- If there's no "lock after 5 failed attempts" rule, they eventually might succeed

**Where it's checked:**  
[src/pages/Login.jsx](src/pages/Login.jsx#L49-L67) — No rate limiting, just returns error

**Risk Level:** 🟡 **MEDIUM**

**How to fix it:**

1. **Track failed login attempts** (requires a backend):
   - Store failed attempts by IP or email
   - After 5 failures in 15 minutes, lock out that account for 30 minutes
   - Firebase has built-in account lockout, but it's not currently configured

2. **Enable Firebase account lockout**:
   - Firebase can temporarily disable accounts after repeated failed logins
   - This is a server-side protection

3. **Consider adding CAPTCHA** after 3 failed attempts:
   - Makes automated attacks harder
   - User still sees it after failed attempts, not the first time

---

### CATEGORY 2: AUTHORIZATION

**Status: ✅ No critical issues found**

Your Firestore rules and data access patterns are correctly implemented. Users cannot access each other's data. However, see related issues under FRONTEND-ONLY SECURITY.

---

### CATEGORY 3: SECRETS AND HARDCODED VALUES

---

#### **ISSUE 3A: EmailJS Credentials Hardcoded in Source Code**

**What the problem is:**  
EmailJS credentials (used to send verification emails to new users) are hardcoded in your JavaScript source file:

```javascript
// src/services/auth.js, lines 14-18
const EMAILJS_SERVICE_ID = "service_xo00s2d";
const EMAILJS_TEMPLATE_ID = "template_didqqo2";
const EMAILJS_CREDENTIALS_TEMPLATE_ID = "template_pfcfdl8";
const EMAILJS_PUBLIC_KEY = "CZMiqgwLc8bXihGxl";
```

The public key is MEANT to be public (that's how EmailJS works), but hardcoding sensitive IDs in the source code makes it:
1. Visible in your Git history forever
2. Exposed if you accidentally commit to a public repo
3. Harder to rotate credentials without code changes

**Real-world example:**  
1. A developer accidentally commits the entire `.git` folder to GitHub
2. Someone finds your repository and sees the EmailJS service ID
3. They use that ID to:
   - Enumerate how many verification templates you have
   - Potentially send emails from your app's identity (though EmailJS limits this)
   - Map your infrastructure

**Where they're used:**  
[src/services/auth.js](src/services/auth.js#L14-L18) — Hardcoded values

**Risk Level:** 🟡 **MEDIUM**

**Why it's a problem:**
- Credentials are exposed in source code forever
- If EmailJS needs to revoke these IDs, code must change and redeploy
- Audit trail of changes is public

**How to fix it:**

1. **Move to environment variables** (BEST FIX):
   ```javascript
   // src/services/auth.js
   const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID;
   const EMAILJS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
   const EMAILJS_CREDENTIALS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID;
   const EMAILJS_PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;
   ```

   Then add to `.env`:
   ```
   VITE_EMAILJS_SERVICE_ID=service_xo00s2d
   VITE_EMAILJS_TEMPLATE_ID=template_didqqo2
   VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID=template_pfcfdl8
   VITE_EMAILJS_PUBLIC_KEY=CZMiqgwLc8bXihGxl
   ```

2. **Commit `.env.example`** (not `.env`) showing the structure:
   ```
   # .env.example
   VITE_EMAILJS_SERVICE_ID=your_service_id_here
   VITE_EMAILJS_TEMPLATE_ID=your_template_id_here
   VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID=your_credentials_template_id_here
   VITE_EMAILJS_PUBLIC_KEY=your_public_key_here
   ```

3. **Rotate these credentials** if your repository ever becomes public

---

#### **ISSUE 3B: Firebase Config in .env (Actually OK, But Worth Understanding)**

**Status: ✅ This is correct**

Your Firebase credentials are in `.env` with the `VITE_` prefix:
```
VITE_FIREBASE_API_KEY=AIzaSyChxnEozPyAEVYwms1mG_X3forJyK5qQCU
VITE_FIREBASE_PROJECT_ID=statemently-avt
```

**Why this is OK:**  
- Firebase API keys are MEANT to be public (used in browsers worldwide)
- Your security comes from Firestore rules, not the API key
- The `VITE_` prefix correctly exposes them to the browser only

**What's protected:**  
- Firestore rules prevent unauthorized database access
- Storage rules prevent unauthorized file access
- Firebase Auth verifies login identity server-side

**Status: No action needed.**

---

### CATEGORY 4: INPUT VALIDATION

---

#### **ISSUE 4A: Employee ID Has No Length or Character Limits Enforced in Code**

**What the problem is:**  
When a user enters their employee ID during signup, the app accepts ANY string:
```javascript
// src/pages/profile.jsx
if (!username.trim() || !email.trim()) {
  setError("Please enter an employee ID and email address.");
  return;
}
```

There's no check for:
- Minimum length (e.g., at least 3 characters)
- Maximum length (e.g., no more than 50 characters)
- Allowed characters (should alphanumeric, no special symbols)

**Real-world example:**  
1. An attacker creates an account with employee ID = `<img src=x onerror=alert('xss')>`
2. This ID is stored in Firestore and displayed in the profile page
3. Every time that profile is viewed, the malicious code executes

**Where it's checked:**  
[src/pages/profile.jsx](src/pages/profile.jsx#L70-L78) — No validation

**Risk Level:** 🟡 **MEDIUM**

**Why it's a problem:**
- Potential for cross-site scripting (XSS) attacks
- Unpredictable employee ID formats could break integrations with other systems
- Could cause database bloat with extreme-length IDs

**How to fix it:**

```javascript
// Add validation in src/pages/profile.jsx
const handleStartVerification = async () => {
  // Add these checks:
  const trimmedUsername = username.trim();
  
  // Length check
  if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
    setError("Employee ID must be between 3 and 50 characters.");
    return;
  }
  
  // Character check (alphanumeric, dots, hyphens only)
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmedUsername)) {
    setError("Employee ID can only contain letters, numbers, dots, hyphens, and underscores.");
    return;
  }
  
  // ... rest of validation
};
```

---

#### **ISSUE 4B: Email Validation Only Accepts Gmail**

**What the problem is:**  
The app only allows Gmail addresses during signup:
```javascript
// src/pages/profile.jsx, line 72
if (!/^[^\s@]+@gmail\.com$/i.test(email.trim())) {
  setError("Please use a valid Gmail address.");
  return;
}
```

This is too restrictive for a business app. Employees should be able to use corporate email addresses (e.g., `@company.com`, `@organization.net`).

**Real-world example:**  
1. Your company uses Google Workspace for corporate emails (e.g., `alice@mycompany.com`)
2. Your company's domain happens to use `.com` or `.co.uk`, not gmail.com
3. Employees cannot sign up because their email doesn't end in `gmail.com`
4. You have to manually override for each employee

**Where it's checked:**  
[src/pages/profile.jsx](src/pages/profile.jsx#L72) — Hardcoded Gmail check

**Risk Level:** 🟢 **LOW** (usability issue, not a security issue)

**How to fix it:**

```javascript
// Better: Accept any valid email format
if (!email.includes("@") || email.trim().length < 5) {
  setError("Please enter a valid email address.");
  return;
}

// Or, if corporate policy requires specific domains:
const allowedDomains = ["gmail.com", "company.com", "organization.net"];
const emailDomain = email.trim().split("@")[1]?.toLowerCase();
if (!allowedDomains.includes(emailDomain)) {
  setError("Please use an email from an approved domain.");
  return;
}
```

---

#### **ISSUE 4C: File Upload Size Limit Not Enforced in Code**

**What the problem is:**  
The UI shows "Maximum file size: 20 MB", but this limit is NOT checked in JavaScript code. Someone could theoretically:
1. Use browser developer tools to remove the size check
2. Upload a 500 MB file
3. Potentially crash or slow down your app and database

**Real-world example:**  
1. A malicious user opens browser dev tools
2. They remove the file size validation
3. They upload a 1 GB file
4. Your app tries to convert it to base64 and store it in Firestore
5. The browser runs out of memory and crashes

**Where it's checked:**  
[src/components/dashboard/UploadPanel.jsx](src/components/dashboard/UploadPanel.jsx#L39) — UI text only, no code validation  
[src/pages/Reader.jsx](src/pages/Reader.jsx) — No size check before processing

**Risk Level:** 🟡 **MEDIUM**

**Why it's a problem:**
- Client-side validation can be bypassed
- Large files could cause denial-of-service (DoS) attacks
- Server/Firestore has limits too (5MB per document), but no graceful error handling

**How to fix it:**

```javascript
// In src/components/dashboard/UploadPanel.jsx
const handleFileSelect = (event) => {
  const file = event.target.files?.[0];
  
  if (!file) return;
  
  // ADD THIS: Check file size
  const MAX_FILE_SIZE_MB = 20;
  const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
  
  if (file.size > MAX_FILE_SIZE_BYTES) {
    setError(`File is too large. Maximum size is ${MAX_FILE_SIZE_MB} MB.`);
    return;
  }
  
  // ... rest of file handling
};
```

---

#### **ISSUE 4D: No Validation of Extracted PDF Text Before Storage**

**What the problem is:**  
When the app extracts text from a PDF (parsing transactions), it saves the raw text with minimal sanitization:

```javascript
// src/services/firestoreStorage.js
previewText: String(entry.previewText || '').trim().slice(0, 4000),
```

It just converts to string and trims. If the PDF contains:
- Extremely long strings
- Binary data disguised as text
- Injection attacks in the text

These could cause issues.

**Real-world example:**  
1. An attacker creates a malicious PDF with embedded code in the text
2. The app extracts this text without sanitizing it
3. When displayed in the UI, the code might execute (if not properly escaped by React)

**Where it's used:**  
[src/services/firestoreStorage.js](src/services/firestoreStorage.js#L28) — previewText stored as-is  
[src/pages/Reader.jsx](src/pages/Reader.jsx#L84-L92) — Text normalization functions exist but are not always applied before storage

**Risk Level:** 🟢 **LOW** (React escapes HTML by default, but bad practice)

**How to fix it:**

```javascript
// Sanitize before storing
import DOMPurify from 'dompurify'; // npm install dompurify

const sanitizeText = (text) => {
  return DOMPurify.sanitize(text, { ALLOWED_TAGS: [] }).trim();
};

export async function saveHistoryEntry(entry) {
  const user = requireUser();

  const nextEntry = {
    // ... other fields
    previewText: sanitizeText(entry.previewText || '').slice(0, 4000),
    // ... rest
  };
  
  // ...
}
```

---

### CATEGORY 5: THIRD-PARTY SERVICES

---

#### **ISSUE 5A: EmailJS Could Be Abused to Send Spam**

**What the problem is:**  
EmailJS is a service that allows your app to send emails. The credentials are hardcoded in the app. While the public key is MEANT to be public, the service IDs and template IDs allow an attacker to:
- Send unlimited verification emails to any email address (spam)
- Potentially discover your EmailJS account structure
- Use your account's email quota to send attacker-controlled emails

**Real-world example:**  
1. An attacker finds your EmailJS service ID
2. They use it to send 10,000 verification emails to random addresses
3. EmailJS temporarily disables your account for abuse
4. Real employees cannot sign up until you investigate

**Where it's used:**  
[src/services/auth.js](src/services/auth.js#L130-L135) — sendVerificationEmail() calls EmailJS

**Risk Level:** 🟡 **MEDIUM**

**Why it's a problem:**
- No rate limiting on email sending
- No verification that the email address being verified actually belongs to the sender
- Credentials are discoverable in the app code

**How to fix it:**

1. **Add rate limiting on email sending** (in your backend, if you have one):
   - Limit to 3 verification emails per IP per hour
   - Limit to 1 verification email per email address per 10 minutes

2. **Use a backend service** to send emails instead:
   - Frontend calls your backend: "Send verification email to alice@gmail.com"
   - Backend validates the request and calls EmailJS
   - Backend enforces rate limits
   - EmailJS credentials stay on the backend only

3. **Rotate EmailJS credentials** if your code is ever exposed publicly

4. **Monitor EmailJS usage**:
   - Set up alerts for unusual email volume
   - Review sent emails regularly

---

### CATEGORY 6: FILE HANDLING

---

#### **ISSUE 6A: File Type Validation Only at HTML Level, Not in Code**

**What the problem is:**  
The file upload input only accepts PDF files via the HTML attribute:
```javascript
<input accept="application/pdf" type="file" />
```

But this is a BROWSER restriction only. Someone using advanced tools could:
1. Remove the restriction in developer tools
2. Upload a file with a fake `.pdf` extension (e.g., `malware.exe.pdf`)
3. The app assumes it's safe and processes it

**Real-world example:**  
1. An attacker opens browser dev tools
2. They change the HTML to: `<input type="file" />`
3. They upload `malware.exe` renamed as `invoice.pdf`
4. Your app's PDF parser fails (returns an error)
5. The file is still stored in Firestore with MIME type `application/octet-stream`

**Where it's restricted:**  
[src/components/dashboard/UploadPanel.jsx](src/components/dashboard/UploadPanel.jsx#L33) — HTML `accept` attribute only  
[src/pages/Reader.jsx](src/pages/Reader.jsx#L19) — Assumes PDF.js can safely parse any file

**Risk Level:** 🟡 **MEDIUM**

**Why it's a problem:**
- Browser restrictions can be bypassed
- No server-side file type validation
- Could upload files that break the PDF parser or expose vulnerabilities in PDF.js

**How to fix it:**

1. **Check the MIME type in JavaScript** (better, but still bypassable):
   ```javascript
   const handleFileSelect = (event) => {
     const file = event.target.files?.[0];
     
     if (file?.type !== "application/pdf") {
       setError("Only PDF files are allowed.");
       return;
     }
     
     // ... continue processing
   };
   ```

2. **Check the file signature** (magic bytes):
   ```javascript
   // PDF files always start with %PDF
   const checkPdfSignature = (file) => {
     return new Promise((resolve) => {
       const reader = new FileReader();
       reader.onload = (e) => {
         const arr = new Uint8Array(e.target.result).subarray(0, 4);
         const header = String.fromCharCode(...arr);
         resolve(header === "%PDF");
       };
       reader.readAsArrayBuffer(file.slice(0, 4));
     });
   };
   ```

3. **Best: Validate on your backend**:
   - Frontend sends file to backend
   - Backend validates MIME type AND magic bytes
   - Backend checks for viruses (VirusTotal API, ClamAV)
   - Backend stores or rejects

---

#### **ISSUE 6B: Files Stored as Base64 Data URLs (Performance & Security Risk)**

**What the problem is:**  
PDF preview files are stored as base64-encoded data URLs directly in Firestore:
```javascript
fileDataUrl: String(entry.fileDataUrl || '').trim().slice(0, 5 * 1024 * 1024), // Max 5MB
```

This means:
- Each PDF is encoded as text and stored in the database
- A 5 MB PDF becomes ~6.7 MB of base64 text
- Firestore stores this text, making queries and backups slower
- If the data is corrupted, it's entire file is lost

**Real-world example:**  
1. An employee uploads 100 PDF statements (average 2 MB each)
2. The app converts each to base64 and stores in Firestore
3. Your Firestore bill goes up because of data storage + bandwidth
4. Backups are slower because of the large text documents

**Where it's used:**  
[src/services/firestoreStorage.js](src/services/firestoreStorage.js#L28) — fileDataUrl stored in Firestore

**Risk Level:** 🟡 **MEDIUM** (data storage and performance issue)

**Why it's a problem:**
- Wastes storage and bandwidth
- Makes queries slower
- No versioning or recovery if data is modified
- Harder to manage files (can't easily delete or replace)

**How to fix it:**

1. **Store files in Firebase Storage instead of Firestore**:
   ```javascript
   // Instead of storing as base64 in Firestore:
   // Upload the file to Firebase Storage
   const ref = firebase.storage().ref(`users/${user.uid}/${filename}`);
   await ref.put(file); // Store the actual file
   
   // Store only the reference in Firestore:
   await saveHistoryEntry({
     ...entry,
     storageRef: `users/${user.uid}/${filename}`, // Just the path, not the data
   });
   ```

2. **Use a CDN for preview images** (if you generate PDF thumbnails):
   - Generate thumbnail on upload
   - Store in Firebase Storage
   - Serve via CDN for fast delivery

3. **Remove old base64 data** from existing documents to save space

---

### CATEGORY 7: FRONTEND-ONLY SECURITY CHECKS

---

#### **ISSUE 7A: Session Token Can Be Manually Modified in Browser**

**What the problem is:**  
The session is stored in `sessionStorage` as a JSON object:
```javascript
sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
```

Someone with access to the browser console can:
1. Type: `sessionStorage.getItem('statementlySession')`
2. Manually edit the JSON to change their `employeeID`
3. Type: `sessionStorage.setItem('statementlySession', newData)`
4. Reload the page

They now appear logged in as a different employee in the browser... BUT, Firebase authentication would still reject them when they try to access the database.

**Real-world example:**  
1. Someone sits at an employee's desk after they log in
2. They open browser dev tools and modify sessionStorage
3. The UI shows them as a different employee
4. They try to view that employee's statements
5. Firebase says "No, your authentication doesn't match" and blocks access

**The Silver Lining:**  
⚠️ This attack doesn't actually work because **Firebase validates on the server**. The session token is just for the UI; real authorization is server-side.

**Where it's used:**  
[src/services/auth.js](src/services/auth.js#L155-L169) — Session stored and retrieved from sessionStorage

**Risk Level:** 🟢 **LOW** (Firebase prevents actual unauthorized access)

**Why it's not a critical issue:**
- Firebase verifies authentication server-side
- Firestore rules enforce access control
- Database queries require real Firebase authentication

**But it's still a bad practice because:**
- UI could show incorrect information
- User might think they've changed accounts
- Confusing and unprofessional

**How to improve it:**

1. **Add tamper detection**:
   ```javascript
   export const getSession = () => {
     try {
       const session = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY));
       if (!session) return null;
       
       // Verify session hasn't been manually edited
       if (session.expiresAt && Date.now() > session.expiresAt) {
         clearSession();
         return null;
       }
       
       // Verify Firebase auth still matches
       if (firebaseAuth.currentUser?.uid !== session.user.uid) {
         clearSession();
         return null;
       }
       
       return session;
     } catch {
       clearSession();
       return null;
     }
   };
   ```

2. **Store session signature** (requires a backend):
   - Backend generates a signed token
   - Frontend stores it (can't be modified without the secret)
   - If modified, signature becomes invalid

---

### CATEGORY 8: DEPENDENCIES

---

#### **ISSUE 8A: Dependency Versions Could Introduce Vulnerabilities**

**What the problem is:**  
All dependencies are pinned to specific versions in `package.json`, which is good. However:
- `firebase`: ^12.18.0 (latest)
- `react`: ^19.2.8 (latest)
- `emailjs-browser`: ^4.4.1 (latest)
- Other dependencies are also recent

The `^` means your build process will automatically install patch updates (e.g., 12.18.0 → 12.18.5). Most patches are security fixes, but they could introduce bugs.

**Real-world example:**  
1. A new patch for Firebase comes out (12.18.5) with a security fix
2. Your app automatically uses it on the next build
3. The patch has an unintended side effect that breaks login
4. Your app is now broken until you roll back

**Where they're used:**  
[package.json](package.json) — All dependencies listed

**Risk Level:** 🟢 **LOW** (modern dependency management is mature)

**Why this isn't a big problem:**
- Patch versions are usually safe
- Security updates are important to receive automatically
- Breaking changes are rare in patch versions

**Best practices:**

1. **Run `npm audit`** regularly to check for known vulnerabilities:
   ```bash
   npm audit
   ```

2. **Use exact versions for production**:
   - Remove `^` and use exact versions like `12.18.0`
   - Update manually after testing

3. **Keep dependencies updated**:
   - Run `npm outdated` to see newer versions
   - Update major versions carefully (test first)

4. **Monitor security advisories**:
   - GitHub notifications
   - `npm audit --fix`

---

## SUMMARY: What's Secure vs. What Needs Fixing

| Category | Status | Main Issues |
|----------|--------|------------|
| **Authentication** | 🔴 Needs Work | Shared key exposed (HIGH), weak password (MEDIUM), no rate limiting (MEDIUM) |
| **Authorization** | ✅ Good | Firestore rules correct, data filtering correct |
| **Secrets** | 🟡 Partial | EmailJS hardcoded (MEDIUM), Firebase config OK |
| **Input Validation** | 🟡 Needs Work | Employee ID no validation (MEDIUM), Gmail-only (LOW), file size not checked (MEDIUM), no text sanitization (LOW) |
| **Third-Party Services** | 🟡 Risky | EmailJS abuse potential (MEDIUM), no rate limiting |
| **File Handling** | 🟡 Needs Work | Type validation browser-only (MEDIUM), base64 storage inefficient (MEDIUM) |
| **Frontend-Only Checks** | 🟢 OK | Session modification possible but Firebase blocks it (LOW) |
| **Dependencies** | ✅ Good | All current versions, but run `npm audit` regularly |

---

## PRIORITY ACTION LIST — Fix These In This Order

### 🔴 CRITICAL (Fix ASAP)

1. **ISSUE 1A: Rotate Onboarding Access Key & Implement Key Rotation System**
   - Current key: `jameelv87@gmail.com`
   - Action: Generate new random key, update `.env` and all deployments
   - Follow the checklist in `SECURITY_NOTES.md`
   - Set calendar reminder to rotate every 3 months
   - **Impact:** Prevents unauthorized account creation
   - **Time to fix:** 30 minutes

2. **ISSUE 3A: Move EmailJS Credentials to Environment Variables**
   - Action: Extract hardcoded EMAILJS_* values to `.env`
   - Create `.env.example` with placeholders
   - **Impact:** Prevents exposure if code is accidentally made public
   - **Time to fix:** 15 minutes

### 🟠 HIGH (Fix This Sprint)

3. **ISSUE 4A: Add Employee ID Validation (Length, Characters)**
   - Action: Add regex check in profile.jsx: `/^[a-zA-Z0-9._-]{3,50}$/`
   - **Impact:** Prevents injection attacks and format issues
   - **Time to fix:** 20 minutes

4. **ISSUE 4C: Add File Size Validation in JavaScript**
   - Action: Check `file.size` before processing
   - **Impact:** Prevents denial-of-service via large files
   - **Time to fix:** 15 minutes

5. **ISSUE 1B: Increase Personal Access Key Length**
   - Action: Change from 6 hex digits to 12 hex digits (16 total characters)
   - **Impact:** Reduces brute-force vulnerability
   - **Time to fix:** 5 minutes (apply to new users only)

6. **ISSUE 6B: Store Files in Firebase Storage Instead of Base64**
   - Action: Migrate from Firestore data URLs to Firebase Storage
   - **Impact:** Saves storage, improves performance, better security
   - **Time to fix:** 2-3 hours (significant refactor)

### 🟡 MEDIUM (Fix Next Sprint)

7. **ISSUE 1C: Implement Login Rate Limiting**
   - Action: Track failed attempts, lock after 5 failures
   - Requires backend or Firebase Cloud Functions
   - **Impact:** Prevents brute-force attacks
   - **Time to fix:** 1-2 hours

8. **ISSUE 5A: Add Rate Limiting to Email Sending**
   - Action: Limit to 3 emails per IP per hour
   - Requires backend
   - **Impact:** Prevents spam abuse
   - **Time to fix:** 1 hour

9. **ISSUE 6A: Add File Type Validation (MIME type + magic bytes)**
   - Action: Check in JavaScript AND validate on backend
   - **Impact:** Prevents malicious file uploads
   - **Time to fix:** 45 minutes

10. **ISSUE 4D: Sanitize Extracted PDF Text**
    - Action: Use DOMPurify to clean text before storage
    - **Impact:** Prevents injection attacks
    - **Time to fix:** 30 minutes

11. **ISSUE 4B: Remove Gmail-Only Email Restriction**
    - Action: Accept any valid email or specific corporate domains
    - **Impact:** Improves usability
    - **Time to fix:** 10 minutes

### 🟢 LOW (Nice to Have, Next Quarter)

12. **ISSUE 7A: Add Session Tamper Detection**
    - Action: Verify Firebase auth matches stored session
    - **Impact:** Improves integrity checks
    - **Time to fix:** 45 minutes

13. **ISSUE 8A: Set Up Dependency Monitoring**
    - Action: Run `npm audit` in CI/CD, set GitHub alerts
    - **Impact:** Early warning of vulnerabilities
    - **Time to fix:** 20 minutes

---

## Quick-Start Security Improvements (Next 2 Hours)

**If you only have 2 hours, do these in this order:**

1. ✅ **Rotate onboarding key** (30 min) — Highest impact
2. ✅ **Move EmailJS to .env** (15 min) — Prevents code exposure
3. ✅ **Add employee ID validation** (20 min) — Prevents injection
4. ✅ **Add file size check** (15 min) — DoS prevention
5. ✅ **Increase personal key length** (5 min) — Brute-force resistance

**Total time:** ~85 minutes. Impact: Eliminates most HIGH-risk issues.

---

## Testing Your Security Fixes

After implementing any fixes, test them:

```bash
# Run linting
npm run lint

# Check for vulnerabilities in dependencies
npm audit

# Verify Firestore rules are correct
firebase rules:test --only firestore

# Verify Storage rules
firebase rules:test --only storage
```

---

## Deployment Checklist

Before deploying any security fix:

- [ ] Test locally with `npm run dev`
- [ ] Test in staging environment (if available)
- [ ] Run `npm audit` — no critical vulnerabilities
- [ ] Review environment variables on deployment platform
- [ ] Confirm all environment variables are set (don't rely on defaults)
- [ ] Test login, signup, file upload flows end-to-end
- [ ] Monitor logs for errors after deployment
- [ ] Document the change in version control

---

## Questions or Concerns?

This review identifies real security issues, but context matters. Some findings depend on:
- How public your code is (is this a public repo or private?)
- Who has access to your servers and deployment
- Your company's risk tolerance
- Compliance requirements (financial, privacy, etc.)

If any finding doesn't apply to your situation, document why and move on.

---

**Review Completed:** September 2, 2026
