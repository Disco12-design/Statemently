# Security Maintenance Checklist

## Onboarding Access Key Rotation (Every 3 Months)

**Next rotation date:** 3 months from the last rotation

**Why:** The shared onboarding key allows new employees to sign up. If this key leaks, anyone can create fake accounts. Rotating it regularly limits the damage if a leak occurs.

### Places to Update VITE_ONBOARDING_ACCESS_KEY:

1. **Local development (.env file)**
   - Location: `/.env`
   - Change: Update value of `VITE_ONBOARDING_ACCESS_KEY`

2. **Vercel deployment (if deployed there)**
   - Go to: Project Settings → Environment Variables
   - Update: `VITE_ONBOARDING_ACCESS_KEY`
   - Re-deploy to apply changes

3. **Netlify deployment (if deployed there)**
   - Go to: Site settings → Build & deploy → Environment
   - Update: `VITE_ONBOARDING_ACCESS_KEY`
   - Re-deploy to apply changes

4. **Docker/Container environments (if applicable)**
   - Update: Dockerfile or docker-compose.yml
   - Rebuild and re-deploy images

5. **CI/CD pipelines (if applicable)**
   - Check: GitHub Actions, GitLab CI, or other CI/CD configs
   - Update environment variable secrets

### Rotation Steps:

1. Generate a new random key (e.g., `OnboardingKey_Q3_2026_RandomHex123456789`)
2. Update all locations listed above **at the same time**
3. Restart all deployed services to pick up the new value
4. Test: Verify new sign-ups work with the new key
5. Document: Update this file with the new rotation date

---

## Other Security Notes

### Session Storage
- User profiles are now stored in `sessionStorage` (cleared when browser closes)
- Previously was `localStorage` (persisted permanently)
- This prevents unauthorized access on shared devices

### Session Expiration
- Sessions now expire after **1 hour** of inactivity
- Checked automatically on every page load
- If expired, user is returned to login

### Firestore Rules
- All database access is protected by Firestore security rules
- Users can only read/write their own statements and transactions
- See `firestore.rules` for details

