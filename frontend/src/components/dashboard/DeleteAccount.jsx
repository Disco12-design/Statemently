import { useState } from "react";
import { AlertTriangle, CircleUserRound, KeyRound, Trash2 } from "lucide-react";
import { deleteOwnAccount } from "../../services/auth";


function DeleteAccount({ session, onDeleted, onCancel }) {
  const employeeID = session?.user?.employeeID || "";

  const [confirmText, setConfirmText] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [error, setError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const confirmMatches =
    confirmText.trim().toLowerCase() === employeeID.trim().toLowerCase();

  const canSubmit = confirmMatches && accessKey.trim().length > 0 && !isDeleting;

  const handleDelete = async () => {
    setError("");

    if (!confirmMatches) {
      setError("Please type your employee ID exactly to confirm.");
      return;
    }

    if (!accessKey.trim()) {
      setError("Please enter your access key to confirm.");
      return;
    }

    setIsDeleting(true);

    try {
      await deleteOwnAccount(employeeID, accessKey.trim());

      onDeleted?.();
    } catch (err) {
      console.error("Failed to delete account:", err);

      if (
        err?.code === "auth/wrong-password" ||
        err?.code === "auth/invalid-credential"
      ) {
        setError("That access key is incorrect. Please try again.");
      } else if (err?.code === "auth/too-many-requests") {
        setError(
          "Too many attempts. Please wait a moment before trying again."
        );
      } else {
        setError(
          "We couldn't delete your account. Please try again, or contact an admin if the problem continues."
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border border-red-100 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <AlertTriangle className="size-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Delete your account
            </h2>

            <p className="mt-0.5 text-sm text-slate-500">
              This action is permanent and cannot be undone.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-red-100 bg-red-50 p-4">
          <p className="text-sm font-semibold text-red-700">
            Deleting your account will:
          </p>

          <ul className="mt-2 space-y-1.5 text-xs leading-5 text-red-700">
            <li>• Permanently remove your profile and login access</li>
            <li>• Free up your employee ID for someone else to use</li>
            <li>• Sign you out immediately, with no way to undo this</li>
          </ul>
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="confirm-id"
              className="text-sm font-semibold text-slate-800"
            >
              Type your employee ID to confirm
            </label>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Enter <span className="font-semibold">{employeeID}</span> exactly
              as shown.
            </p>

            <div className="relative mt-3">
              <CircleUserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#F59E0B]" />

              <input
                id="confirm-id"
                value={confirmText}
                onChange={(event) => {
                  setConfirmText(event.target.value);
                  if (error) setError("");
                }}
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none shadow-[0_8px_16px_-8px_rgba(0,0,0,0.5)] transition focus:border-red-400 focus:bg-white focus:ring-4 focus:ring-red-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="access-key"
              className="text-sm font-semibold text-slate-800"
            >
              Confirm your access key
            </label>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              For your security, re-enter your access key that was emailed to you when creating the account in order to proceed.
            </p>

            <div className="mt-3 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 shadow-[0_8px_16px_-8px_rgba(0,0,0,0.5)] focus-within:border-red-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-red-50">
              <KeyRound className="size-4 text-[#F59E0B]" />

              <input
                id="access-key"
                type="password"
                autoComplete="current-password"
                value={accessKey}
                onChange={(event) => {
                  setAccessKey(event.target.value);
                  if (error) setError("");
                }}
                className="w-full bg-transparent px-3 py-3 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm font-medium text-red-600">
            {error}
          </p>
        )}

        <div className="mt-7 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row-reverse">
          <button
            type="button"
            onClick={handleDelete}
            disabled={!canSubmit}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="size-4" />
            {isDeleting ? "Deleting account..." : "Permanently delete my account"}
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isDeleting}
              className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default DeleteAccount;