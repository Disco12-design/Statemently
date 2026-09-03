---
name: employee-auth-onboarding
description: "Use when implementing or reviewing this React app's frontend-only employee authentication flow: shared onboarding access key, employee ID and Gmail profile creation, simulated email-code verification, generated personal access key delivery, client-side JWT session gating, and temporary in-session statement access."
---

# Employee Authentication Onboarding

Implement the app's authentication as a clearly labeled frontend prototype. Keep the workflow deterministic, testable, and consistent across login, profile setup, logout, and protected routes.

## Product flow

1. A new user opens the login screen and enters only the pre-issued shared onboarding access key.
2. Validate that key against the existing local credential source. Do not expose the key in visible UI, logs, or error messages.
3. On success, create or resume the profile setup flow.
4. Collect a unique employee ID and a Gmail address.
5. Generate a six-digit verification code locally and present a simulated email-verification step. In prototype mode, make the test-code behavior explicit in code or a development-only affordance; never claim that Gmail was contacted.
6. After successful verification, generate a personal access key for the user.
7. Show a completion state explaining that the employee ID and personal access key would be delivered by email. Since there is no email service, record only the minimum local prototype data needed to continue.
8. Future login uses the employee ID and generated personal access key, not the shared onboarding key.
9. On logout, remove the active session token and any transient in-memory statement data. Do not promise durable storage or account recovery without a backend.

## Session and JWT rules

- Store the active prototype session in `sessionStorage`, not `localStorage`, so closing the browser session ends access.
- Create a signed-looking JWT-shaped token only for client-side route gating. It must not be described as secure authentication: without a backend secret and server verification, users can modify it.
- Centralize token creation, parsing, expiry checks, and logout cleanup in a small auth utility rather than duplicating logic in pages.
- Treat all client-side credentials and statement data as untrusted. Never put the shared key, personal key, verification code, or statement contents in URL parameters.
- Add a visible or documented prototype limitation that real security, Gmail delivery, durable user records, and server-side authorization require a backend or managed authentication provider.

## Implementation guidance

- Reuse the existing local credential source and React Router structure.
- Keep onboarding and returning-login states distinct so a user cannot reach protected routes with only an unverified profile.
- Persist only the profile/session data needed for the current prototype. Prefer a minimal record containing employee ID, email, personal access key, verification status, token, and expiry.
- Handle empty input, malformed Gmail addresses, wrong keys, wrong or expired codes, duplicate employee IDs, refreshes, and logout.
- Do not log secrets or verification codes in production paths.
- Use accessible labels, keyboard-operable controls, disabled/loading states, and clear non-secret error messages.

## Completion checklist

- Shared onboarding key accepts a new user without requiring an employee ID.
- Employee ID and Gmail address are collected before verification.
- Verification cannot be bypassed by advancing the UI stepper.
- Personal access key is generated only after verification and is used for later login.
- The active session is held in `sessionStorage` and expires or clears on logout.
- Protected routes redirect unauthenticated users to login.
- Statement data is unavailable after logout or session expiry.
- Build and lint pass, and focused tests cover first login, invalid credentials, verification failure, returning login, refresh, and logout.
- UI copy distinguishes simulated email delivery and client-only JWT gating from real security capabilities.
