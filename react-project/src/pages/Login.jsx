import { useState } from "react";
import {
  IdCard,
  KeyRound,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  FileSearch,
  Landmark,
  BadgeCheck,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import loginImage from "../assets/login.jpg";
import logo from "../assets/converted_images.jpeg";

import { authenticateEmployee } from "../services/auth";

function Login({ onLogin }) {
  const navigate = useNavigate();

  const [employeeID, setEmployeeID] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [showAccessKey, setShowAccessKey] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    // Normalize inputs once
    const normalizedEmployeeID = employeeID.trim();
    const normalizedAccessKey = accessKey.trim();

    if (!normalizedEmployeeID) {
      const message = "Please enter your employee ID.";
      setError(message);
      toast.warning(message);
      return;
    }

    if (!normalizedAccessKey) {
      const message = "Please enter your access key.";
      setError(message);
      toast.warning(message);
      return;
    }

    setIsLoading(true);

    try {
      const profile = await authenticateEmployee(
        normalizedEmployeeID,
        normalizedAccessKey
      );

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

      let message = "Invalid employee ID or access key.";

      if (err.code === "auth/too-many-requests") {
        message = "Too many failed attempts. Please wait a few minutes before trying again.";
      } else if (err.code === "auth/network-request-failed") {
        message = "Network error. Check your connection and try again.";
      }

      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[#EFEFED] p-3 font-sans text-slate-900 sm:p-6 lg:p-10">

      <div className="grid w-full max-w-6xl grid-cols-1 overflow-hidden rounded-3xl lg:grid-cols-2">

        {/* ================= LEFT SIDE ================= */}
        <section className="flex min-h-155 flex-col justify-between border border-slate-200/60 bg-linear-to-b from-white via-white to-[#F7F5EE] p-6 shadow-sm sm:p-10 md:p-12 lg:min-h-155 lg:p-14">

          <div>

            {/* Brand */}
            <div className="mb-8 flex items-center gap-3 sm:mb-10">
              <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:size-12">
                <img
                  src={logo}
                  alt="AV Thomas & Associates logo"
                  className="size-full object-cover"
                />
              </div>

              <div className="min-w-0">
                <span className="block truncate text-sm font-extrabold uppercase tracking-tight text-slate-900 sm:text-lg">
                  AV Thomas & Associates
                </span>

                <span className="flex items-center gap-1 text-[10px] text-slate-400 sm:text-xs">
                  <ShieldCheck size={12} />
                  Secure workspace
                </span>
              </div>
            </div>

            {/* Heading */}
            <div className="mb-7 sm:mb-8">
              <h1 className="text-3xl font-normal tracking-tight text-slate-900 sm:text-4xl">
                Welcome Back
              </h1>

              <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-500 sm:text-sm">
                Log in with your Employee ID and Access Key
                to access your dashboard and analyse bank
                statements across the top 5 South African banks.
              </p>
            </div>

            {/* Login form */}
            <form onSubmit={handleSubmit} className="space-y-4">

              {/* Employee ID */}
              <div className="relative flex items-center rounded-full border border-slate-200 bg-white shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-all duration-200 focus-within:border-black focus-within:ring-1 focus-within:ring-black focus-within:shadow-[0_6px_20px_rgba(0,0,0,0.45)]">

                <div className="flex items-center pl-3 pr-2 sm:pl-4">
                  <div className="flex size-8 items-center justify-center rounded-full border border-slate-200/70 bg-slate-50">
                    <IdCard className="size-4 text-slate-600" />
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
                  placeholder="Employee ID"
                  className="w-full rounded-full bg-transparent py-3.5 pr-5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>

              {/* Access Key */}
              <div className="relative flex items-center rounded-full border border-slate-200 bg-white shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-all duration-200 focus-within:border-black focus-within:ring-1 focus-within:ring-black focus-within:shadow-[0_6px_20px_rgba(0,0,0,0.45)]">

                <div className="flex items-center pl-3 pr-2 sm:pl-4">
                  <div className="flex size-8 items-center justify-center rounded-full border border-slate-200/70 bg-slate-50">
                    <KeyRound className="size-4 text-slate-600" />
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
                  className="w-full rounded-full bg-transparent py-3.5 pr-12 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowAccessKey((previous) => !previous)
                  }
                  className="absolute right-3 flex size-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none sm:right-4"
                  aria-label={
                    showAccessKey
                      ? "Hide access key"
                      : "Show access key"
                  }
                >
                  {showAccessKey ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>

              {/* Error */}
              {error && (
                <div
                  className="flex items-center gap-2 px-2 text-sm text-red-600"
                  role="alert"
                >
                  <ShieldCheck size={15} />
                  <span>{error}</span>
                </div>
              )}

              {/* Login */}
              <button
                type="submit"
                disabled={isLoading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-black py-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#4d4049] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {isLoading ? (
                  <>
                    <LoaderCircle
                      size={17}
                      className="animate-spin"
                    />
                    Logging in...
                  </>
                ) : (
                  <>
                    <LogIn size={17} />
                    Log In
                  </>
                )}
              </button>

              {/* Signup */}
              <p className="mt-4 flex items-center justify-center gap-4 text-xs text-slate-500">
                Don't have an account?

                <button
                  type="button"
                  onClick={() => navigate("/signup")}
                  className="inline-flex items-center gap-1 font-semibold text-slate-900 transition hover:text-[#A01A7D]"
                >
                  <UserPlus size={13} />
                  Sign up here
                </button>
              </p>
            </form>
          </div>
        </section>

        {/* ================= RIGHT SIDE ================= */}
        <section className="relative min-h-90 overflow-hidden border border-slate-200/50 bg-slate-900 shadow-sm sm:min-h-105 lg:min-h-155">

          <img
            src={loginImage}
            alt="Financial statement desk"
            className="h-full w-full object-cover object-center"
          />

          {/* Gradient */}
          <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-black/20" />

         

          {/* Bottom badge */}
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 text-white backdrop-blur-md sm:bottom-8 sm:left-8 sm:right-8 sm:p-4">

            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-white/90">
                <FileSearch size={14} />
                Statement Analysis Workspace
              </p>

              <p className="mt-1 flex items-center gap-1.5 text-[10px] text-white/70 sm:text-[11px]">
                <Landmark size={12} />
                5 SA Banks Automated OCR
              </p>
            </div>

            <span className="flex shrink-0 items-center gap-1 rounded-full border border-white/30 bg-white/20 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white sm:px-2.5 sm:text-[10px]">
              <BadgeCheck size={12} />
              Enterprise
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}

export default Login;