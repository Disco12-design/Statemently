import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  KeyRound,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import {
  employeeIDExists,
  employeeEmailExists,
  createFirebaseEmployeeAccount,
  deleteFirebaseEmployeeAccount,
  generatePersonalAccessKey,
  createVerificationChallenge,
  isVerificationCodeValid,
  saveProfile,
  sendVerificationEmail,
  sendCredentialsEmail,
} from "../services/auth";

import logo_2 from "../assets/logo-bg-remove.png";
import DeleteAccount from "../components/dashboard/DeleteAccount";




function Profile({ session, onComplete, onCancel, onAccountDeleted }) {
  const [step, setStep] = useState(1);

  // NEW — toggles between the normal "logged in" card and the
  // delete-account confirmation flow, both rendered from this file.
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");

  const [verificationCode, setVerificationCode] = useState("");
  // FIX: was a bare string with no expiry. Now holds
  // { code, expiresAt } from createVerificationChallenge, so the
  // "expires in 10 minutes" the UI promises is actually enforced via
  // isVerificationCodeValid instead of being purely cosmetic text.
  const [challenge, setChallenge] = useState(null);

  const [error, setError] = useState("");

  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCheckingID, setIsCheckingID] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isResendingCredentials, setIsResendingCredentials] =
    useState(false);

  const [credentialsSent, setCredentialsSent] = useState(false);

  // Tracks whether the Firebase account has actually been created.
  // Used to (a) stop users from rewinding and re-creating a second
  // account, and (b) know whether cancel needs to clean anything up.
  const [accountCreated, setAccountCreated] = useState(false);

  // The generated key is kept in state (not a throwaway local var) so
  // that if the credentials email fails, we can retry sending the
  // SAME key instead of generating a new one against an account that
  // was already created with the old one.
  const [generatedAccessKey, setGeneratedAccessKey] = useState("");

  if (session?.user) {
    // NEW — swap in the delete-account confirmation flow in place of
    // the normal logged-in card, without leaving Profile.jsx.
    if (showDeleteAccount) {
      return (
        <DeleteAccount
          session={session}
          onCancel={() => setShowDeleteAccount(false)}
          onDeleted={() => {
            setShowDeleteAccount(false);
            onAccountDeleted?.();
          }}
        />
      );
    }

    return (
      <div className="min-h-screen bg-[#f5f6f8] text-slate-900 flex items-center justify-center p-6">
        <section className="w-full max-w-sm rounded-2xl bg-slate-900 p-6 text-white shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F59E0B]">
                Login details
              </p>

              <div className="flex items-center gap-3">
                <img
                  src={logo_2}
                  alt="AV Thomas & Associates logo"
                  className="size-8"
                />

                <h2 className="mt-2 text-lg font-semibold">
                  AV Thomas &amp; Associates
                </h2>
              </div>
            </div>

            <div className="flex size-9 items-center justify-center rounded-lg bg-white/10">
              <KeyRound className="size-4 text-[#A01A7D]" />
            </div>
          </div>

          <div className="mt-7 space-y-4 border-t border-white/10 pt-5">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                Username
              </p>

              <p className="mt-1 text-sm font-medium text-white">
                {session.user.employeeID}
              </p>
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                Access credentials
              </p>

              {/* FIX: removed hardcoded "STA-XXXXXXX" placeholder.
                  We deliberately never re-display the raw access key
                  here — it was only ever shown once, in the
                  credentials email, which is the correct security
                  behavior. This just states that plainly instead of
                  showing fake data. */}
              <div className="mt-2 flex items-center gap-2">
                <Mail className="size-4 text-slate-400" />

                <p className="text-xs text-slate-400">
                  Your access key was emailed to you when this
                  account was created. Check your inbox for it.
                </p>
              </div>
            </div>
          </div>

          {/* NEW — entry point into the delete-account flow */}
          <div className="mt-7 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={() => setShowDeleteAccount(true)}
              className="text-xs font-semibold text-red-300 hover:text-red-200"
            >
              Delete account
            </button>
          </div>
        </section>
      </div>
    );
  }

  // STEP 1: CHECK EMPLOYEE ID + EMAIL + SEND VERIFICATION CODE
  const handleStartVerification = async () => {
    // Guard: don't let a rewind-and-resubmit create a second account
    // for a session that already has one.
    if (accountCreated) {
      setError(
        "An account has already been created for this session. Please finish or cancel setup."
      );
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    setError("");

    if (!trimmedUsername || !trimmedEmail) {
      setError("Please enter an employee ID and email address.");
      return;
    }

    // Employee ID length
    if (trimmedUsername.length < 3) {
      setError("Employee ID must be at least 3 characters long.");
      return;
    }

    if (trimmedUsername.length > 50) {
      setError("Employee ID must not exceed 50 characters.");
      return;
    }

    // Employee ID characters
    if (!/^[a-zA-Z0-9_-]+$/.test(trimmedUsername)) {
      setError(
        "Employee ID can only contain letters, numbers, hyphens (-), and underscores (_) and no spacing."
      );
      return;
    }

    // Basic email validation
    if (
      !trimmedEmail.includes("@") ||
      trimmedEmail.length < 5 ||
      !trimmedEmail.includes(".")
    ) {
      setError("Please enter a valid email address.");
      return;
    }

    setIsCheckingID(true);

    try {
      const alreadyExists = await employeeIDExists(trimmedUsername);

      if (alreadyExists) {
        setError("That employee ID is already in use.");
        return;
      }

      // FIX: also check the email isn't already registered to a
      // different account. Previously only the employee ID was
      // checked, so duplicate emails went through silently.
      const emailAlreadyExists = await employeeEmailExists(trimmedEmail);

      if (emailAlreadyExists) {
        setError(
          "That email address is already registered to an account."
        );
        return;
      }
    } catch (err) {
      console.error("Failed to check employee ID/email:", err);

      setError(
        "We couldn't check the employee ID and email. Please try again."
      );

      return;
    } finally {
      setIsCheckingID(false);
    }

    setIsSendingCode(true);

    try {
      const newChallenge = createVerificationChallenge();

      await sendVerificationEmail(trimmedEmail, newChallenge.code);

      setChallenge(newChallenge);
      setVerificationCode("");
      setStep(2);
    } catch (err) {
      console.error("Failed to send verification email:", err);

      setError(
        "Couldn't send the verification email. Please try again."
      );
    } finally {
      setIsSendingCode(false);
    }
  };

  // RESEND VERIFICATION CODE
  const handleResendCode = async () => {
    const trimmedEmail = email.trim().toLowerCase();

    setIsSendingCode(true);
    setVerificationCode("");
    setError("");

    try {
      const newChallenge = createVerificationChallenge();

      await sendVerificationEmail(trimmedEmail, newChallenge.code);

      setChallenge(newChallenge);
    } catch (err) {
      console.error("Failed to resend code:", err);

      setError("Couldn't resend the code. Please try again.");
    } finally {
      setIsSendingCode(false);
    }
  };

  // STEP 2: VERIFY EMAIL
  // NOTE (security): this still compares the code against state held
  // in the browser (`expectedCode`), which is readable via DevTools.
  // A real fix requires the verification check to happen server-side
  // (e.g. a Cloud Function that stores the code and validates it,
  // returning only a pass/fail + short-lived token). That's outside
  // what this component alone can fix — flagging it so it isn't lost.
  const handleVerify = async () => {
    setError("");

    if (!isVerificationCodeValid(challenge, verificationCode)) {
      // FIX: distinguish "expired" from "wrong" now that expiry is
      // actually checked, so users aren't told to re-check an email
      // whose code has simply timed out.
      const isExpired = challenge && Date.now() > challenge.expiresAt;

      setError(
        isExpired
          ? "That code has expired. Please request a new one."
          : "The verification code is incorrect. Please check your email and try again."
      );
      return;
    }

    setIsVerifying(true);

    try {
      const trimmedUsername = username.trim();
      const trimmedEmail = email.trim().toLowerCase();

      // NOTE: employeeIDExists only checks for a *saved profile* doc
      // (written at the very end of setup), not whether a Firebase
      // Auth account already exists for this ID — those are created
      // earlier, right below. So this is just a cheap, optimistic
      // pre-check for a nicer error message; it can't fully close the
      // race window. The real, authoritative uniqueness guard is
      // Firebase Auth itself, which throws auth/email-already-in-use
      // from createFirebaseEmployeeAccount if the ID is genuinely
      // taken — that's caught specifically below.
      const looksFree = !(await employeeIDExists(trimmedUsername));

      if (!looksFree) {
        setError(
          "That employee ID was just taken by someone else. Please go back and choose a different one."
        );
        return;
      }

      const generatedKey = generatePersonalAccessKey();

      await createFirebaseEmployeeAccount(trimmedUsername, generatedKey);

      // FIX: mark the account as created and persist the key in
      // state right after creation succeeds — regardless of whether
      // the credentials email below succeeds. This is what makes
      // "resend credentials" and "cancel cleans up" possible.
      setAccountCreated(true);
      setGeneratedAccessKey(generatedKey);

      try {
        await sendCredentialsEmail(trimmedEmail, trimmedUsername, generatedKey);

        setCredentialsSent(true);
        setError("");
        setStep(3);
      } catch (err) {
        console.error("Failed to send credentials email:", err);

        setCredentialsSent(false);

        // FIX: the account already exists at this point (see above),
        // so we still advance to step 3 and offer a "resend" action
        // that reuses the same key, instead of leaving the user
        // stuck on step 2 where retrying would try to recreate an
        // account that already exists.
        setStep(3);
        setError(
          "Your account was created, but the credentials email failed to send. Use the resend button below."
        );
      }
    } catch (err) {
      console.error("Failed to create Firebase employee account:", err);

      // FIX: this is the real, authoritative uniqueness check (see
      // note above employeeIDExists). Give a specific, actionable
      // message instead of the generic fallback in this case.
      if (err?.code === "auth/email-already-in-use") {
        setError(
          "That employee ID is already taken. Please go back and choose a different one."
        );
      } else {
        setError("We couldn't complete the account setup. Please try again.");
      }
    } finally {
      setIsVerifying(false);
    }
  };

  // FIX: new — resend credentials without regenerating the key or
  // recreating the account.
  const handleResendCredentials = async () => {
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    setIsResendingCredentials(true);
    setError("");

    try {
      await sendCredentialsEmail(trimmedEmail, trimmedUsername, generatedAccessKey);

      setCredentialsSent(true);
    } catch (err) {
      console.error("Failed to resend credentials email:", err);

      setError("Still couldn't send the email. Please try again in a moment.");
    } finally {
      setIsResendingCredentials(false);
    }
  };

  // STEP 3: FINISH SETUP
  const handleFinishSetup = async () => {
    setError("");
    setIsFinishing(true);

    try {
      const trimmedUsername = username.trim();
      const trimmedEmail = email.trim().toLowerCase();

      await saveProfile({
        employeeID: trimmedUsername,
        email: trimmedEmail,
        emailVerified: true,
        name: trimmedUsername,
      });

      onComplete?.({
        profile: {
          employeeID: trimmedUsername,
          email: trimmedEmail,
          emailVerified: true,
          name: trimmedUsername,
        },
      });
    } catch (err) {
      console.error("Failed to save profile:", err);

      setError(
        "Your account was created, but we couldn't save your profile. Please try again setting up your account."
      );
    } finally {
      setIsFinishing(false);
    }
  };

  // FIX: new — cancel now cleans up an orphaned Firebase account if
  // one was created but profile setup was never finished. Previously
  // `onCancel` was called directly with no cleanup at all, so
  // cancelling after step 2 left a permanent orphaned account and
  // burned that employee ID forever.
  const handleCancel = async () => {
    if (!accountCreated) {
      onCancel?.();
      return;
    }

    setIsCancelling(true);
    setError("");

    try {
      await deleteFirebaseEmployeeAccount(username.trim());
    } catch (err) {
      console.error(
        "Failed to clean up orphaned account on cancel:",
        err
      );

      // We still let the user leave — but surface this clearly,
      // since silent failure here is exactly how orphaned accounts
      // happen. Consider logging this server-side for manual cleanup.
      setError(
        "Setup was cancelled, but we couldn't fully clean up the account. Please contact an admin if you try this employee ID again."
      );
    } finally {
      setIsCancelling(false);
      onCancel?.();
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900">
      <header className="mt-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
              Profile
            </h1>
          </div>

          <span className="mr-4 hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:flex">
            <ShieldCheck className="size-4" />
            Secure workspace
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_310px] lg:py-10 xl:px-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="max-w-xl">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-xl bg-[#F59E0B] text-white shadow-sm shadow-indigo-200">
                <UserRound className="size-5" />
              </div>

              <div>
                <h2 className="text-lg font-semibold">
                  {step === 1
                    ? "Create your login identity"
                    : step === 2
                      ? "Verify your email address"
                      : "Your login details are ready"}
                </h2>

                <p className="mt-0.5 text-sm text-slate-500">
                  {step === 1
                    ? "Choose the details you will use to access your workspace."
                    : step === 2
                      ? "Enter the code we sent to confirm your login identity."
                      : "Your AV Thomas & Associates access details have been prepared."}
                </p>
              </div>
            </div>

            {/* Progress */}
            <div
              className="mt-8 flex items-center gap-2"
              aria-label="Profile setup progress"
            >
              <button
                type="button"
                onClick={() => setStep(1)}
                // FIX: once the account has actually been created,
                // going back to step 1 and resubmitting would create
                // a second orphaned account. Disable rewinding here.
                disabled={accountCreated}
                className={`flex items-center gap-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                  step === 1
                    ? "text-[#00A896]"
                    : step > 1
                      ? "text-emerald-700"
                      : "text-slate-400"
                }`}
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full ${
                    step === 1
                      ? "bg-[#A01A7D] text-white"
                      : "bg-emerald-500 text-white"
                  }`}
                >
                  {step > 1 ? <Check className="size-4" /> : "1"}
                </span>

                Username
              </button>

              <span className="h-px w-8 bg-slate-200 sm:w-16" />

              <button
                type="button"
                onClick={() => step >= 2 && setStep(2)}
                disabled={step < 2 || accountCreated}
                className={`flex items-center gap-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                  step === 2
                    ? "text-[#00A896]"
                    : step > 2
                      ? "text-emerald-700"
                      : "text-slate-400"
                }`}
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full ${
                    step === 2
                      ? "bg-[#A01A7D] text-white"
                      : step > 2
                        ? "bg-emerald-500 text-white"
                        : "border border-slate-200 bg-white"
                  }`}
                >
                  {step > 2 ? <Check className="size-4" /> : "2"}
                </span>

                Verify email
              </button>

              <span className="h-px w-8 bg-slate-200 sm:w-16" />

              <button
                type="button"
                onClick={() => step === 3 && setStep(3)}
                disabled={step < 3}
                className={`flex items-center gap-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                  step === 3 ? "text-[#00A896]" : "text-slate-400"
                }`}
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full ${
                    step === 3
                      ? "bg-[#A01A7D] text-white"
                      : "border border-slate-200 bg-white"
                  }`}
                >
                  3
                </span>

                Finish
              </button>
            </div>

            <form
              className="mt-9 space-y-5"
              onSubmit={(event) => event.preventDefault()}
            >
              {/* ================================================= */}
              {/* STEP 1 */}
              {/* ================================================= */}

              {step === 1 && (
                <>
                  <div>
                    <label
                      htmlFor="username"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Choose a username
                    </label>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      This will be used as your employee ID when you log
                      in.
                    </p>

                    {/* FIX: border-slate-950 (near-black) changed to
                        border-slate-200 to match the rest of the
                        page's input styling. */}
                    <div className="mt-3 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-[#00A896] focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-50">
                      <UserRound className="size-4 text-slate-400" />

                      <input
                        id="username"
                        autoComplete="username"
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value);

                          if (error) {
                            setError("");
                          }
                        }}
                        className="w-full bg-transparent px-3 py-3 text-sm outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Email address
                    </label>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      We will send your verification code here.
                    </p>

                    <div className="mt-3 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-[#00A896] focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-50">
                      <Mail className="size-4 text-slate-400" />

                      <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => {
                          setEmail(event.target.value);

                          if (error) {
                            setError("");
                          }
                        }}
                        className="w-full bg-transparent px-3 py-3 text-sm outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartVerification}
                    disabled={isSendingCode || isCheckingID}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-[#A01A7D] disabled:opacity-60"
                  >
                    {isCheckingID
                      ? "Checking employee ID..."
                      : isSendingCode
                        ? "Sending code..."
                        : "Continue to verification"}

                    {!isSendingCode && !isCheckingID && (
                      <ArrowRight className="size-4" />
                    )}
                  </button>
                </>
              )}

              {/* ================================================= */}
              {/* STEP 2 */}
              {/* ================================================= */}

              {step === 2 && (
                <>
                  <div>
                    <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-[#F59E0B] p-4">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-[#A01A7D] shadow-sm">
                        <Mail className="size-5" />
                      </div>

                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
                          Code sent to
                        </p>

                        <p className="mt-1 text-sm font-medium text-white">
                          {email}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="verification-code"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Enter verification code
                    </label>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Use the six-digit code from your email. The code
                      expires in 10 minutes.
                    </p>

                    <input
                      id="verification-code"
                      inputMode="numeric"
                      maxLength="6"
                      placeholder="000000"
                      value={verificationCode}
                      onChange={(event) => {
                        setVerificationCode(
                          event.target.value.replace(/\D/g, "")
                        );

                        setError("");
                      }}
                      className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center text-2xl font-semibold tracking-[0.5em] text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-[#00A896] focus:bg-white focus:ring-4 focus:ring-indigo-50"
                    />

                    <button
                      type="button"
                      onClick={handleResendCode}
                      disabled={isSendingCode}
                      className="mt-3 text-xs font-semibold text-[#A01A7D] hover:text-[#00A896] disabled:opacity-60"
                    >
                      {isSendingCode
                        ? "Resending..."
                        : "Didn't receive a code? Resend email"}
                    </button>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      <ChevronLeft className="size-4" />
                      Back to details
                    </button>

                    <button
                      type="button"
                      onClick={handleVerify}
                      disabled={isVerifying || verificationCode.length !== 6}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#A01A7D] focus:outline-none focus:ring-4 focus:ring-[#00A896] disabled:opacity-60"
                    >
                      {isVerifying ? "Verifying..." : "Verify email"}

                      {!isVerifying && <ArrowRight className="size-4" />}
                    </button>
                  </div>
                </>
              )}

              {/* ================================================= */}
              {/* STEP 3 */}
              {/* ================================================= */}

              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex flex-col items-center rounded-xl border border-emerald-100 bg-emerald-50 px-5 py-8 text-center">
                    <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500 text-white">
                      <Check className="size-7" />
                    </div>

                    <h3 className="mt-4 text-base font-semibold text-slate-900">
                      Email verified successfully
                    </h3>

                    <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
                      {credentialsSent
                        ? `Your access key has been generated and emailed to ${email}.`
                        : "Your account was created, but the credentials email hasn't gone out yet."}
                    </p>

                    {/* FIX: new — lets the user recover from a failed
                        credentials email without losing the account
                        or the key. */}
                    {!credentialsSent && (
                      <button
                        type="button"
                        onClick={handleResendCredentials}
                        disabled={isResendingCredentials}
                        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-[#A01A7D] disabled:opacity-60"
                      >
                        {isResendingCredentials
                          ? "Resending..."
                          : "Resend credentials email"}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-5">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      disabled={isFinishing}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-50"
                    >
                      <ChevronLeft className="size-4" />
                      Back to verification
                    </button>

                    <button
                      type="button"
                      onClick={handleFinishSetup}
                      disabled={isFinishing}
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-[#A01A7D] focus:outline-none focus:ring-4 focus:ring-[#00A896] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isFinishing ? "Saving profile..." : "Finish setup"}

                      {!isFinishing && (
                        <Check className="size-4 text-[#00A896]" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Error */}
            {error && (
              <p role="alert" className="mt-4 text-sm font-medium text-red-600">
                {error}
              </p>
            )}

            {/* Cancel */}
            {onCancel && (
              <button
                type="button"
                onClick={handleCancel}
                disabled={isFinishing || isCancelling}
                className="mt-5 text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-50"
              >
                {isCancelling
                  ? "Cancelling and cleaning up..."
                  : "Cancel profile setup"}
              </button>
            )}
          </div>
        </section>

        {/* ===================================================== */}
        {/* RIGHT SIDEBAR */}
        {/* ===================================================== */}

        <aside className="space-y-4">
          <section className="rounded-2xl bg-slate-900 p-6 text-white shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F59E0B]">
                  Login details
                </p>

                <h2 className="mt-2 text-lg font-semibold">
                  AV Thomas &amp; Associates
                </h2>
              </div>

              <div className="flex size-9 items-center justify-center rounded-lg bg-white/10">
                <KeyRound className="size-4 text-indigo-200" />
              </div>
            </div>

            <div className="mt-7 space-y-4 border-t border-white/10 pt-5">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                  Username
                </p>

                <p className="mt-1 text-sm font-medium text-white">
                  {username || "Your employee ID"}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">
                  Access key
                </p>

                <p className="mt-1 text-sm font-medium text-white">
                  {credentialsSent
                    ? "Emailed to your inbox"
                    : "Will be emailed after verification"}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-start gap-2 rounded-lg bg-white/10 p-3 text-xs leading-5 text-slate-300">
              <Mail className="mt-0.5 size-4 shrink-0 text-[#A01A7D]" />

              <div>
                <p className="font-semibold">
                  {credentialsSent
                    ? "Email sent successfully"
                    : "Sending credentials..."}
                </p>

                <p className="mt-1">
                  Your employee ID and secure access key{" "}
                  {credentialsSent ? "have been" : "will be"} emailed. Use
                  these credentials to log in.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Check className="size-4 text-[#00A896]" />
              Setup checklist
            </div>

            <ul className="mt-4 space-y-3 text-xs text-slate-500">
              <li className="flex items-center gap-3">
                <span
                  className={`size-2 rounded-full ${
                    step >= 1 ? "bg-[#A01A7D]" : "bg-slate-200"
                  }`}
                />
                Create a unique username
              </li>

              <li className="flex items-center gap-3">
                <span
                  className={`size-2 rounded-full ${
                    step >= 2 ? "bg-[#A01A7D]" : "bg-slate-200"
                  }`}
                />
                Verify your email address
              </li>

              <li className="flex items-center gap-3">
                <span
                  className={`size-2 rounded-full ${
                    step >= 3 ? "bg-[#A01A7D]" : "bg-slate-200"
                  }`}
                />
                Receive your access key
              </li>
            </ul>
          </section>
        </aside>
      </main>
    </div>
  );
}

export default Profile;