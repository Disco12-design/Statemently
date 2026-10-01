# Firestore TTL (Time To Live) Policies Setup

This guide explains how to enable automatic document expiration in Firestore for temporary data collections. TTL policies ensure that temporary documents (sessions, verification codes, rate limits) are automatically deleted after expiration, preventing the database from growing indefinitely.

## Collections with TTL Policies

| Collection | TTL Field | Duration | Purpose |
|---|---|---|---|
| `onboardingSessions` | `expiresAt` | 30 minutes | Temporary session tokens for user onboarding |
| `verificationChallenges` | `expiresAt` | 10 minutes | Temporary verification codes for email confirmation |
| `rateLimits` | `expiresAt` | 15+ minutes | Rate limiting data to prevent brute force attacks |

## Prerequisites

- Access to your Google Cloud Project
- Firestore database already created
- Sufficient IAM permissions (Editor or Firestore Admin)

## Option 1: Enable via Google Cloud Console

### Step 1: Navigate to Firestore Data Policies
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project
3. Navigate to **Firestore** → **Data** → **Collections**
4. Look for the **TTL policies** tab (or navigate to **Firestore** → **Data** → **TTL policies**)

### Step 2: Create TTL Policy for `onboardingSessions`
1. Click **Create Policy**
2. Select collection: `onboardingSessions`
3. Select field: `expiresAt`
4. Click **Create**

### Step 3: Create TTL Policy for `verificationChallenges`
1. Click **Create Policy**
2. Select collection: `verificationChallenges`
3. Select field: `expiresAt`
4. Click **Create**

### Step 4: Create TTL Policy for `rateLimits`
1. Click **Create Policy**
2. Select collection: `rateLimits`
3. Select field: `expiresAt`
4. Click **Create**

## Option 2: Enable via gcloud CLI

### Prerequisites
```bash
# Install/update gcloud CLI
curl https://sdk.cloud.google.com | bash
exec -l $SHELL

# Initialize gcloud
gcloud init

# Set your project
gcloud config set project YOUR_PROJECT_ID
```

### Create TTL Policies
```bash
# Enable the Firestore admin API (if not already enabled)
gcloud services enable firestore.googleapis.com

# Create TTL policy for onboardingSessions
gcloud firestore data-policies create \
  --collection-group=onboardingSessions \
  --ttl-field=expiresAt

# Create TTL policy for verificationChallenges
gcloud firestore data-policies create \
  --collection-group=verificationChallenges \
  --ttl-field=expiresAt

# Create TTL policy for rateLimits
gcloud firestore data-policies create \
  --collection-group=rateLimits \
  --ttl-field=expiresAt
```

## Option 3: Enable via Terraform (Infrastructure as Code)

If using Terraform to manage your infrastructure:

```hcl
# firestore.tf

resource "google_firestore_ttl_config" "onboarding_sessions_ttl" {
  name = "projects/YOUR_PROJECT_ID/databases/(default)/collectionGroups/onboardingSessions"
  ttl  = "expiresAt"
}

resource "google_firestore_ttl_config" "verification_challenges_ttl" {
  name = "projects/YOUR_PROJECT_ID/databases/(default)/collectionGroups/verificationChallenges"
  ttl  = "expiresAt"
}

resource "google_firestore_ttl_config" "rate_limits_ttl" {
  name = "projects/YOUR_PROJECT_ID/databases/(default)/collectionGroups/rateLimits"
  ttl  = "expiresAt"
}
```

Apply with:
```bash
terraform apply
```

## Verification

After enabling TTL policies:

1. **Check Policy Status**
   - Go to Firestore → TTL policies in Cloud Console
   - Verify all three policies are listed and active

2. **Test TTL (Development Only)**
   - Create a test document with `expiresAt: Date.now() + 60000` (expires in 1 minute)
   - Wait 2 minutes and check if it's auto-deleted
   - TTL policies typically run every 24 hours, so immediate deletion isn't guaranteed

3. **Monitor in Cloud Logs**
   - Go to Cloud Logging
   - Filter by resource type: `cloud_firestore`
   - Look for TTL deletion events

## Important Notes

### How TTL Works
- Firestore checks documents **once per 24 hours** by default
- TTL deletes documents where `expiresAt` ≤ current time
- The field must be of type **Timestamp** (milliseconds since epoch)
- Deletion is asynchronous and not real-time

### Cost Implications
- **No additional cost** for TTL policies themselves
- **Reduces storage costs** by automatically cleaning up temporary data
- **Reduces read costs** since fewer expired documents need querying

### Security Considerations
- TTL operates at the database level, independent of Firestore rules
- No special Firestore rule changes needed
- Deletes happen automatically regardless of security rules

### Field Format
Ensure your code sets `expiresAt` as a **number** (milliseconds since epoch):
```javascript
// ✅ Correct
expiresAt: Date.now() + 30 * 60 * 1000

// ❌ Wrong
expiresAt: new Date(Date.now() + 30 * 60 * 1000)  // Creates Date object
```

The codebase already handles this correctly in:
- [backend/lib/rateLimiter.js](backend/lib/rateLimiter.js) (now updated)
- [backend/lib/profiles.js](backend/lib/profiles.js)
- [backend/auth.js](backend/auth.js)

## Disabling TTL Policies

If you need to disable a TTL policy:

**Via Console:**
1. Go to Firestore → TTL policies
2. Click the policy
3. Click **Delete** (be careful!)

**Via gcloud:**
```bash
gcloud firestore data-policies delete \
  projects/YOUR_PROJECT_ID/databases/(default)/collectionGroups/collectionName
```

## Additional Resources

- [Firestore TTL Documentation](https://cloud.google.com/firestore/docs/ttl)
- [Google Cloud Console](https://console.cloud.google.com/)
- [gcloud CLI Documentation](https://cloud.google.com/sdk/gcloud)

## Checklist

- [ ] All three TTL policies created (onboardingSessions, verificationChallenges, rateLimits)
- [ ] Policies verified in Firestore Console
- [ ] Code updated with `expiresAt` fields (done - rateLimiter.js updated)
- [ ] Tested in development environment
- [ ] Deployed to production
- [ ] Documented in team wiki/runbooks
