import { useState } from "react";
import { IdCard, KeyRound, Eye, EyeOff } from "lucide-react";
import { toast } from "react-toastify";
import loginImage from "../assets/login.jpg";
import logo from "../assets/converted_images.jpeg";

import {
  authenticateEmployee,
  getSharedOnboardingKey,
  startOnboardingSession,
} from "../services/auth";

function Login({ onLogin }) {
  const [employeeID, setEmployeeID] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [showAccessKey, setShowAccessKey] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    if (!accessKey.trim()) {
      const message = "Please enter your access key.";

      setError(message);
      toast.warning(message);
      return;
    }

    setIsLoading(true);

    try {
      // New user profile setup
      if (!employeeID.trim()) {
        if (accessKey.trim() !== getSharedOnboardingKey()) {
          const message =
            "That access key is not valid for profile setup.";

          setError(message);
          toast.error(message);
          return;
        }

        startOnboardingSession();

        toast.success(
          "Access key accepted. Complete your profile."
        );

        onLogin({ onboarding: true });
        return;
      }

      // Existing user login
      const profile = await authenticateEmployee(employeeID, accessKey);

      if (!profile) {
        const message = "Invalid employee ID or access key.";

        setError(message);
        toast.error(message);
        return;
      }

      const result = await onLogin({ profile });

      if (!result?.success) {
        const message =
          result?.message ||
          "Invalid employee ID or access key.";

        setError(message);
        toast.error(message);
        return;
      }
    } catch (err) {
      console.error("Login failed:", err);

      const message = "Something went wrong. Please try again.";

      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#EFEFED] flex items-center justify-center p-3 sm:p-6 lg:p-10 font-sans text-slate-900">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2">
        {/* Left column */}
        <section className=" bg-linear-to-b from-white via-white to-[#F7F5EE] p-8 sm:p-12 lg:p-14 shadow-sm border border-slate-200/60 flex flex-col justify-between min-h-155">
          <div>
            {/* Logo and brand */}
            <div className="flex items-center gap-2 mb-10">
              <div>
                <img
                  src={logo}
                  alt="AV Thomas & Associates logo"
                  className="size-12"
                />
              </div>

              <span className="font-extrabold tracking-tight text-lg text-slate-900 uppercase">
                AV Thomas & Associates
              </span>
            </div>

            {/* Heading */}
            <div className="mb-8">
              <h1 className="text-3xl sm:text-4xl font-normal tracking-tight text-slate-900">
                Welcome to Statemently
              </h1>

              <p className="mt-3 text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md">
                Sign in to read, analyse and validate bank statements in
                seconds, across the top 5 South African banks. No more
                manual line-by-line parsing.
              </p>
            </div>

            {/* Login form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Employee ID input */}
              <div className="relative flex items-center rounded-full bg-white border border-slate-200 shadow-sm transition-all focus-within:border-black focus-within:ring-1 focus-within:ring-black">
                <div className="pl-4 pr-2 flex items-center text-slate-500">
                  <div className="size-7 rounded-full bg-slate-50 border border-slate-200/70 flex items-center justify-center">
                    <IdCard className="size-3.5 text-slate-600" />
                  </div>
                </div>

                <input
                  type="text"
                  value={employeeID}
                  onChange={(event) => {
                    setEmployeeID(event.target.value);

                    if (error) {
                      setError("");
                    }
                  }}
                  autoComplete="username"
                  placeholder="Employee ID (returning users)"
                  className="w-full bg-transparent py-3.5 pr-5 text-sm text-slate-900 placeholder:text-slate-400 outline-none rounded-full"
                />
              </div>

              {/* Access key input */}
              <div className="relative flex items-center rounded-full bg-white border border-slate-200 shadow-sm transition-all focus-within:border-black focus-within:ring-1 focus-within:ring-black">
                <div className="pl-4 pr-2 flex items-center text-slate-500">
                  <div className="size-7 rounded-full bg-slate-50 border border-slate-200/70 flex items-center justify-center">
                    <KeyRound className="size-3.5 text-slate-600" />
                  </div>
                </div>

                <input
                  type={showAccessKey ? "text" : "password"}
                  value={accessKey}
                  onChange={(event) => {
                    setAccessKey(event.target.value);

                    if (error) {
                      setError("");
                    }
                  }}
                  autoComplete="current-password"
                  placeholder="Access Key"
                  className="w-full bg-transparent py-3.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 outline-none rounded-full"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowAccessKey((previous) => !previous)
                  }
                  className="absolute right-4 text-slate-400 hover:text-slate-700 focus:outline-none transition cursor-pointer"
                  tabIndex={-1}
                  aria-label={
                    showAccessKey
                      ? "Hide access key"
                      : "Show access key"
                  }
                >
                  {showAccessKey ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>

              {/* Inline error message */}
              {error && (
                <p className="px-2 text-sm text-red-600" role="alert">
                  {error}
                </p>
              )}

              {/* Submit button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 rounded-full bg-black text-white py-3.5 text-sm font-medium hover:bg-slate-800 active:scale-[0.99] transition shadow-sm disabled:bg-slate-400 cursor-pointer flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <span className="inline-flex items-center gap-2">
                    <svg
                      className="size-4 animate-spin text-white"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                     
                    </svg>

                    Signing in...
                  </span>
                ) : employeeID.trim() ? (
                  "Log In"
                ) : (
                  "Start profile setup"
                )}
              </button>

              <p className="text-center text-xs text-slate-500">
                New users can leave Employee ID blank and continue with
                the shared onboarding key.
              </p>
            </form>
          </div>
        </section>

        {/* Right column */}
        <section className=" overflow-hidden shadow-sm relative mr-4 min-h-105 lg:min-h-155 bg-slate-900 border border-slate-200/50">
          <img
            src={loginImage}
            alt="Financial statement desk"
            className="w-full h-full object-cover object-center"
          />

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-black/20" />

          {/* Floating badge */}
          <div className="absolute bottom-8 left-8 right-8 p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-white flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-white/90">
                Statement Analysis Workspace
              </p>

              <p className="text-[11px] text-white/70">
                5 SA Banks Automated OCR
              </p>
            </div>

            <span className="px-2.5 py-1 rounded-full bg-white/20 text-[10px] font-bold uppercase tracking-wider text-white border border-white/30">
              Enterprise
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}

export default Login;