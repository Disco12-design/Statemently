# Firestore TTL Cleanup Implementation Summary

## Overview
Added Firestore Time-To-Live (TTL) policies to automatically clean up temporary documents in three collections:
- **onboardingSessions** (30-minute expiration)
- **verificationChallenges** (10-minute expiration)  
- **rateLimits** (15+ minute expiration)

## Changes Made

### 1. Backend Code Updates

#### [backend/lib/rateLimiter.js](backend/lib/rateLimiter.js)
- **Added `expiresAt` field** to rate limit documents
- Updated `computeNextState()` to calculate expiration timestamp
- Field is set to the later of: lockout expiration or window expiration
- Ensures documents persist long enough to be useful, then auto-delete

**Key Changes:**
```javascript
// Before: No expiresAt field
{ count, windowStart, lockedUntil, updatedAt }

// After: Includes expiresAt for TTL policy
{ count, windowStart, lockedUntil, expiresAt, updatedAt }
```

#### [backend/lib/profiles.js](backend/lib/profiles.js)
- ✅ **Already has `expiresAt`** for onboarding sessions (30 min)
- ✅ **Already has `expiresAt`** for verification challenges (10 min)
- No changes needed - fields were already implemented

### 2. Firestore Configuration

#### [frontend/firestore.rules](frontend/firestore.rules)
- Added documentation comments for TTL policies on temporary collections
- Clarified that `onboardingSessions`, `verificationChallenges`, and `rateLimits` are server-only with automatic cleanup
- Referenced setup guide for configuration details

### 3. Deployment Guide

#### [FIRESTORE_TTL_SETUP.md](FIRESTORE_TTL_SETUP.md) ✨ NEW FILE
Comprehensive guide with three setup options:
1. **Google Cloud Console UI** - Point-and-click setup
2. **gcloud CLI** - Command-line approach
3. **Terraform** - Infrastructure as Code

Includes:
- Step-by-step instructions for each method
- Verification procedures
- Important notes on TTL behavior and costs
- Security considerations
- Troubleshooting tips

## Technical Details

### TTL Field Format
All `expiresAt` fields use **milliseconds since epoch** (standard JavaScript `Date.now()`):
```javascript
// Correct format used throughout the codebase
expiresAt: Date.now() + 30 * 60 * 1000  // 30 minutes from now
```

### How TTL Works
1. Firestore checks documents **once per 24 hours**
2. Documents where `expiresAt` ≤ current time are automatically deleted
3. Deletion is asynchronous and not real-time
4. **No cost** for TTL policies - actually **reduces** storage costs

### Cost Impact
- ✅ **Reduces storage** by auto-deleting temporary data
- ✅ **Reduces read operations** from querying expired documents
- ✅ **No additional charges** for TTL functionality

## Next Steps (To Complete)

The code is ready. Now you need to **enable TTL policies in Firestore**:

### Quick Start (Google Cloud Console)
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Navigate to Firestore → TTL policies
3. Create policy for `onboardingSessions` with field `expiresAt`
4. Create policy for `verificationChallenges` with field `expiresAt`
5. Create policy for `rateLimits` with field `expiresAt`

### Full Instructions
See [FIRESTORE_TTL_SETUP.md](FIRESTORE_TTL_SETUP.md) for detailed setup via CLI or Terraform.

## Testing

After enabling TTL policies in production:
1. Verify policies appear in Firestore Console
2. Monitor Cloud Logs for TTL deletion events
3. Confirm old documents are being cleaned up

## Files Modified

| File | Type | Changes |
|------|------|---------|
| [backend/lib/rateLimiter.js](backend/lib/rateLimiter.js) | Modified | Added `expiresAt` field to rate limit documents |
| [frontend/firestore.rules](frontend/firestore.rules) | Modified | Added TTL documentation and collection comments |
| [FIRESTORE_TTL_SETUP.md](FIRESTORE_TTL_SETUP.md) | Created | Complete TTL setup guide |

## Security Impact

✅ **Improves Security:**
- Automatically cleans up temporary verification codes
- Prevents rate limit documents from being stored indefinitely
- No sensitive data accumulation

✅ **No Firestore Rule Changes Needed:**
- TTL operates independently of security rules
- Deletions happen automatically at the database level

## Related Documentation

- [Firestore TTL Official Docs](https://cloud.google.com/firestore/docs/ttl)
- [Frontend Firestore Rules](frontend/firestore.rules)
- [Backend Rate Limiter](backend/lib/rateLimiter.js)
- [Backend Profiles (Onboarding/Verification)](backend/lib/profiles.js)
