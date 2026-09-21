import { useState } from "react";
import {
  KeyRound,
  Eye,
  EyeOff,
  UserPlus,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import signupImage from "../assets/login.jpg";
import logo from "../assets/converted_images.jpeg";
import { Classic } from "../components/loading-ui/classic";

import { verifySharedOnboardingKey } from "../Api/authApi";
import { beginOnboarding } from "../services/auth";

function Signup({ onSignup }) {
  const navigate = useNavigate();
  const [accessKey, setAccessKey] = useState("");
  const [showAccessKey, setShowAccessKey] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    const trimmedKey = accessKey.trim();
    if (!trimmedKey) {
      const message = "Please enter your access key.";
      setError(message);
      toast.warning(message);
      return;
    }

    setIsLoading(true);

    try {
      const result = await verifySharedOnboardingKey(trimmedKey);

      if (!result?.valid || !result?.sessionToken) {
        const message = "That access key is not valid for profile setup.";
        setError(message);
        toast.error(message);
        return;
      }

      // Store the verified onboarding session token for the profile setup
      sessionStorage.setItem("onboardingSessionToken", result.sessionToken);

      await beginOnboarding();

      toast.success("Access key accepted. Complete your profile.");

      onSignup({ onboarding: true, sessionToken: result.sessionToken });
    } catch (err) {
      console.error("Signup failed:", err);

      let message = err.message || "Something went wrong. Please try again.";

      if (err.status === 429) {
        const waitMinutes = err.retryAfterSeconds ? Math.ceil(err.retryAfterSeconds / 60) : 15;
        message = `Too many attempts. Please wait ${waitMinutes} minutes before trying again.`;
      } else if (err.status === 400) {
        message = err.message || "That access key is not valid for profile setup.";
      } else if (err.status === 0) {
        message = "Unable to connect to the backend server. Please verify the backend is running.";
      }

      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#EFEFED] flex items-center justify-center p-3 sm:p-6 lg:p-10 font-sans text-slate-900">
      <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-[65%_35%] lg:grid-cols-2 overflow-hidden rounded-3xl">
        {/* ================= LEFT COLUMN ================= */}
        <section className="bg-linear-to-b from-white via-white to-[#F7F5EE] p-8 sm:p-12 lg:p-14 shadow-sm border border-slate-200/60 flex flex-col justify-between min-h-155">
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

              <span className="font-extrabold tracking-tight text-lg text-slate-900 uppercase flex items-center gap-1.5">
                AV Thomas & Associates
              </span>
            </div>

            {/* Heading */}
            <div className="mb-8">
              <h1 className="text-3xl sm:text-4xl font-normal tracking-tight text-slate-900">
                Create Your Account
              </h1>

              <p className="mt-3 text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md flex items-start gap-2">
                <span>
                  Sign up to read, analyze and validate bank statements in
                  seconds, across the top 5 South African banks. No more manual
                  line-by-line parsing.
                </span>
              </p>
            </div>

            {/* Signup form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Access key input */}
              <div className="relative flex items-center rounded-full bg-white border border-slate-200 shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-all duration-200 focus-within:border-black focus-within:ring-1 focus-within:ring-black focus-within:shadow-[0_6px_20px_rgba(0,0,0,0.45)]">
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
                  autoComplete="off"
                  placeholder="Access Key"
                  className="w-full bg-transparent py-3.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 outline-none rounded-full"
                />

                <button
                  type="button"
                  onClick={() => setShowAccessKey((previous) => !previous)}
                  className="absolute right-4 text-slate-400 hover:text-slate-700 focus:outline-none transition cursor-pointer"
                  tabIndex={-1}
                  aria-label={
                    showAccessKey ? "Hide access key" : "Show access key"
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
                className="w-full mt-2 rounded-full bg-[#000000] text-white py-3.5 text-sm font-medium hover:bg-[#4d4049] active:scale-[0.99] transition shadow-sm disabled:bg-slate-400 cursor-pointer flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <span className="inline-flex items-center gap-2">
                    <Classic className="size-4" />
                    Setting up...
                  </span>
                ) : (
                  <>
                    <UserPlus className="size-4" />
                    Create Account
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </button>

              {/* Login link */}
              <div className="flex-1 py-2">
              <p className="text-center text-xs text-slate-500 mt-4">
                Already have an account?
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="font-semibold ml-2 text-slate-900 hover:text-[#A01A7D] transition"
                >
                  Log in here
                </button>
              </p>
              </div>
            </form>
          </div>
        </section>

        {/* ================= RIGHT COLUMN ================= */}

        <section className="hidden md:block overflow-hidden shadow-sm relative min-h-105 lg:min-h-155 bg-slate-900 border border-slate-200/50">
          <img
            src={signupImage}
            alt="Financial statement desk"
            className="w-full h-full object-cover object-center"
          />

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-black/20" />

          {/* Floating badge */}
          <div className="absolute bottom-2 left-4 right-4 flex items-center justify-between gap-2 rounded-2xl border border-white/20 bg-white/10 p-3 text-white backdrop-blur-md sm:bottom-6 sm:left-6 sm:right-6 sm:p-3.5 lg:bottom-8 lg:left-8 lg:right-8 lg:gap-3 lg:p-4">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-white/90 sm:text-xs">
                Statement Analysis Workspace
              </p>

              <p className="mt-0.5 text-[9px] text-white/70 sm:text-[10px] lg:text-[11px]">
                5 SA Banks Automated OCR
              </p>
            </div>

            <span className="flex shrink-0 items-center gap-1 rounded-full border border-white/30 bg-white/20 px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white sm:px-2.5 sm:text-[9px] lg:text-[10px]">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Enterprise
            </span> 
          </div>
        </section>
      </div>
    </main>
  );
}

export default Signup;
