import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom"; // CHANGE: added for redirect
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
  sendVerificationCode,
  verifyCode,
  createEmployeeAccount,
  finishSetup,
  cancelSetup,
} from "../Api/authApi";

import { deleteFirebaseEmployeeAccount } from "../services/auth";
import logo_2 from "../assets/logo-bg-remove.png";
import DeleteAccount from "../components/dashboard/DeleteAccount";

// CHANGE: set this to your real dashboard route
const DASHBOARD_ROUTE = "/dashboard";

const generateAccessKey = () => {
  const bytes = new Uint8Array(9);

  crypto.getRandomValues(bytes);

  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "A")
    .replace(/\//g, "B")
    .replace(/=/g, "");
};

function Profile({ session, onComplete, onCancel, onAccountDeleted }) {
  const navigate = useNavigate(); // CHANGE: must stay above any early return

  const [step, setStep] = useState(1);

  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");

  const [verificationCode, setVerificationCode] = useState("");

  const [error, setError] = useState("");

  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const [credentialsSent, setCredentialsSent] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [createdProfile, setCreatedProfile] = useState(null);

  // CHANGE: tracks that setup finished, so cleanup never deletes a finished account
  const [setupCompleted, setSetupCompleted] = useState(false);

  const [sessionToken] = useState(() =>
    sessionStorage.getItem("onboardingSessionToken"),
  );

  // Best-effort cleanup if the tab/browser is closed mid-setup.
  // The Cancel button is the primary cleanup mechanism.
  // CHANGE 1: skipped once setup is completed.
  // CHANGE 2: removed the visibilitychange handler. It fired whenever the user
  // switched tabs (e.g. to open the email with their code) and deleted the
  // account they had just created.
  useEffect(() => {
    if (!accountCreated || !username || setupCompleted) return;

    const handleBeforeUnload = () => {
      deleteFirebaseEmployeeAccount(username).catch(() => {});
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [accountCreated, username, setupCompleted]);

  //
  if (session?.user && !accountCreated) {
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

              <div className="mt-2 flex items-center gap-2">
                <Mail className="size-4 text-slate-400" />

                <p className="text-xs text-slate-400">
                  Your access key was emailed to you when this account was
                  created. Check your inbox for it.
                </p>
              </div>
            </div>
          </div>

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

  const describeApiError = (err, fallback) => {
    if (err?.status === 429) {
      const seconds = err.retryAfterSeconds;

      return seconds
        ? `Too many attempts. Try again in about ${Math.ceil(
            seconds / 60,
          )} minute(s).`
        : "Too many attempts. Please try again later.";
    }

    if (err?.status === 0) {
      return "Unable to reach the server. Please check your connection and try again.";
    }

    return err?.message || fallback;
  };

  const handleStartVerification = async () => {
    if (accountCreated) {
      setError(
        "An account has already been created for this session. Please finish or cancel setup.",
      );
      return;
    }

    if (!sessionToken) {
      setError(
        "Your onboarding session has expired or wasn't started properly. Please go back and re-enter the onboarding key.",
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

    if (trimmedUsername.length < 3) {
      setError("Employee ID must be at least 3 characters long.");
      return;
    }

    if (trimmedUsername.length > 50) {
      setError("Employee ID must not exceed 50 characters.");
      return;
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(trimmedUsername)) {
      setError(
        "Employee ID can only contain letters, numbers, hyphens (-), and underscores (_) and no spacing.",
      );
      return;
    }

    if (
      !trimmedEmail.includes("@") ||
      trimmedEmail.length < 5 ||
      !trimmedEmail.includes(".")
    ) {
      setError("Please enter a valid email address.");
      return;
    }

    setIsSendingCode(true);

    try {
      await sendVerificationCode(sessionToken, trimmedUsername, trimmedEmail);

      setUsername(trimmedUsername);
      setEmail(trimmedEmail);
      setVerificationCode("");
      setStep(2);
    } catch (err) {
      console.error("Failed to send verification email:", err);

      setError(
        describeApiError(
          err,
          "Couldn't send the verification email. Please try again.",
        ),
      );
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleResendCode = async () => {
    if (!sessionToken) {
      setError("Your onboarding session has expired. Please start over.");
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    setIsSendingCode(true);
    setVerificationCode("");
    setError("");

    try {
      await sendVerificationCode(sessionToken, trimmedUsername, trimmedEmail);
    } catch (err) {
      console.error("Failed to resend code:", err);

      setError(
        describeApiError(err, "Couldn't resend the code. Please try again."),
      );
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleVerify = async () => {
    if (!sessionToken) {
      setError("Your onboarding session has expired. Please start over.");
      return;
    }

    if (verificationCode.length !== 6) {
      setError("Please enter the six-digit verification code.");
      return;
    }

    setError("");
    setIsVerifying(true);

    try {
      await verifyCode(sessionToken, verificationCode);

      const trimmedUsername = username.trim();
      const newKey = generateAccessKey();

      const result = await createEmployeeAccount(sessionToken, newKey, {
        employeeID: trimmedUsername,
        email: email.trim().toLowerCase(),
        name: trimmedUsername,
      });

      setAccountCreated(true);
      setCredentialsSent(true);
      setCreatedProfile(result);
      setStep(3);
    } catch (err) {
      console.error("Verification/account creation failed:", err);

      if (err?.status === 401) {
        setError(
          "That code is invalid, expired, or your session timed out. Please request a new code.",
        );
      } else if (err?.status === 409) {
        setError(
          "That employee ID or email is already registered. Please go back and choose different details.",
        );
      } else if (err?.status === 400) {
        setError(
          "The verification code is incorrect. Please check your email and try again.",
        );
      } else {
        setError(
          describeApiError(
            err,
            "We couldn't complete the account setup. Please try again.",
          ),
        );
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleFinishSetup = async () => {
    setError("");
    setIsFinishing(true);

    try {
      await finishSetup(sessionToken, createdProfile);

      // Cleanup token from sessionStorage
      sessionStorage.removeItem("onboardingSessionToken");

      // CHANGE: mark finished so the unload cleanup can never delete this account
      setSetupCompleted(true);

      onComplete?.({
        profile: createdProfile,
      });

      // CHANGE: go to the dashboard; replace stops Back returning to setup
      navigate(DASHBOARD_ROUTE, { replace: true });
    } catch (err) {
      console.error("finishSetup failed:", err);
      setError("Failed to finalize profile setup. Please try again.");
    } finally {
      setIsFinishing(false);
    }
  };

  const handleCancel = async () => {
    sessionStorage.removeItem("onboardingSessionToken");

    if (!accountCreated) {
      onCancel?.();
      return;
    }

    setIsCancelling(true);
    setError("");

    try {
      await cancelSetup(sessionToken);
    } catch (err) {
      console.error("Failed to clean up orphaned account on cancel:", err);

      setError(
        "Setup was cancelled, but we couldn't fully clean up the account. Please contact an admin if you try this employee ID again.",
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

      {/* CHANGE: tablet (md → below lg) is a 70/30 split: form 70%, info 30%.
          lg and up keep the original layout (fluid form + 310px sidebar).
          Below md it stays a single stacked column. */}
      <main className="mx-auto grid max-w-6xl gap-6 px-5 py-7 sm:px-8 md:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:grid-cols-[minmax(0,1fr)_310px] lg:py-10 xl:px-12">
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

            <div
              className="mt-8 flex items-center gap-2"
              aria-label="Profile setup progress"
            >
              <button
                type="button"
                onClick={() => setStep(1)}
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
                      This will be used as your employee ID when you log in.
                    </p>

                    <div className="group mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 shadow-sm shadow-slate-900/5 transition duration-200 hover:border-slate-300 focus-within:border-[#00A896] focus-within:bg-white focus-within:shadow-md focus-within:shadow-[#00A896]/10 focus-within:ring-4 focus-within:ring-[#00A896]/15">
                      <UserRound className="size-4 shrink-0 text-slate-400 transition-colors group-focus-within:text-[#00A896]" />

                      <input
                        id="username"
                        autoComplete="username"
                        placeholder="e.g. jane_doe"
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value);

                          if (error) {
                            setError("");
                          }
                        }}
                        className="w-full bg-transparent py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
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

                    <div className="group mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 shadow-sm shadow-slate-900/5 transition duration-200 hover:border-slate-300 focus-within:border-[#00A896] focus-within:bg-white focus-within:shadow-md focus-within:shadow-[#00A896]/10 focus-within:ring-4 focus-within:ring-[#00A896]/15">
                      <Mail className="size-4 shrink-0 text-slate-400 transition-colors group-focus-within:text-[#00A896]" />

                      <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@company.com"
                        value={email}
                        onChange={(event) => {
                          setEmail(event.target.value);

                          if (error) {
                            setError("");
                          }
                        }}
                        className="w-full bg-transparent py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartVerification}
                    disabled={isSendingCode}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-[#A01A7D] disabled:opacity-60"
                  >
                    {isSendingCode
                      ? "Sending code..."
                      : "Continue to verification"}

                    {!isSendingCode && <ArrowRight className="size-4" />}
                  </button>
                </>
              )}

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
                      Use the six-digit code from your email.
                    </p>

                    <input
                      id="verification-code"
                      inputMode="numeric"
                      maxLength="6"
                      placeholder="000000"
                      value={verificationCode}
                      onChange={(event) => {
                        setVerificationCode(
                          event.target.value.replace(/\D/g, ""),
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
                      Your access key has been generated and emailed to {email}.
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-5">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      disabled={isFinishing || accountCreated}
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

            {error && (
              <p role="alert" className="mt-4 text-sm font-medium text-red-600">
                {error}
              </p>
            )}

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
                  {credentialsSent ? "have been" : "will be"} emailed. Use these
                  credentials to log in.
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
