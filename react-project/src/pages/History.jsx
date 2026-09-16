import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  FileText,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "react-toastify";
import { deleteHistoryEntry, getHistory } from "../services/firestoreStorage";

const BANK_COLORS = {
  absa: "#cf423a",
  nedbank: "#009346",
  "standard bank": "#0033A0",
  standardbank: "#0033A0",
  fnb: "#009999",
  capitec: "#ff0000",
};

const DEFAULT_BANK_COLOR = "#94a3b8";

function getBankColor(bankName) {
  const key = String(bankName || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

  return BANK_COLORS[key] || DEFAULT_BANK_COLOR;
}

function History() {
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState("");
  const [recordPendingDelete, setRecordPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const unsubscribe = getHistory((data) => {
      setRecords(data);
    });

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  const filteredRecords = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return records;
    }

    return records.filter((record) =>
      [
        record.fileName,
        record.fileType,
        record.bank,
        record.scannedAt,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(normalizedQuery),
      ),
    );
  }, [query, records]);

  const formatDate = (value) => {
    const date = value?.toDate?.() || new Date(value);

    return Number.isNaN(date.getTime())
      ? "Unknown date"
      : date.toLocaleDateString("en-ZA", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  };

  const formatTime = (value) => {
    const date = value?.toDate?.() || new Date(value);

    return Number.isNaN(date.getTime())
      ? "Unknown time"
      : date.toLocaleTimeString("en-ZA", {
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  const requestDelete = (record) => {
    setRecordPendingDelete(record);
  };

  const cancelDelete = () => {
    if (isDeleting) return;

    setRecordPendingDelete(null);
  };

  const confirmDelete = async () => {
    const record = recordPendingDelete;

    if (!record) return;

    if (!record.firestoreId) {
      console.error("Delete error: record has no firestoreId", record);
      toast.error(`Failed to delete "${record.fileName}"`);
      setRecordPendingDelete(null);
      return;
    }

    try {
      setIsDeleting(true);

      await deleteHistoryEntry(record.firestoreId);

      setRecords((currentRecords) =>
        currentRecords.filter(
          (item) => item.firestoreId !== record.firestoreId,
        ),
      );

      toast.success(`"${record.fileName}" was deleted`);
      setRecordPendingDelete(null);
    } catch (error) {
      console.error("Delete error:", error);
      toast.error(`Failed to delete "${record.fileName}"`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-white px-3 py-4 sm:px-5 sm:py-6 md:px-8 md:py-8">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="mb-6 flex items-start gap-3 sm:mb-8">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#D97706] text-white shadow-md shadow-[#D97706]/30 sm:size-12">
            <FileText size={22} />
          </div>

          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl md:text-3xl">
              Scan history
            </h1>

            <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-500 sm:text-sm">
              A record of statements you&apos;ve scanned. For your privacy,
              only the file name, bank, and transaction count are kept here.
              The PDF content and transaction details are never stored and
              only live in your browser while you are using the Reader.
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-300/40 ring-1 ring-black/5 sm:p-5 md:p-6">
          {/* Card Header */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">
                Your documents
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                <span className="font-semibold text-[#00A896]">
                  {filteredRecords.length}
                </span>{" "}
                of {records.length} documents
              </p>
            </div>

            {/* Search */}
            <label className="relative block w-full lg:max-w-sm">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search file, bank or type"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition focus:border-[#00A896] focus:ring-2 focus:ring-[#00A896]/20"
              />
            </label>
          </div>

          {/* Empty State */}
          {filteredRecords.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-12 text-center sm:py-14">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#00A896]/10 text-[#00A896]">
                <FileText size={26} />
              </div>

              <h3 className="mt-4 text-sm font-semibold text-slate-800">
                {records.length
                  ? "No matching documents"
                  : "No scanned documents yet"}
              </h3>

              <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
                {records.length
                  ? "Try a different search."
                  : "Process a bank statement in Reader and it will appear here."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="mt-5 space-y-3 md:hidden">
                {filteredRecords.map((record) => (
                  <div
                    key={record.firestoreId}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-md shadow-slate-200/70 transition-shadow hover:shadow-lg"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#00A896]/10">
                        <FileText
                          size={20}
                          className="text-white"
                          fill="#F59E0B"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-semibold text-slate-900"
                          title={record.fileName}
                        >
                          {record.fileName}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {record.transactionCount || 0} transactions
                        </p>
                      </div>

                      <span className="shrink-0 rounded-full bg-[#00A896]/10 px-2 py-1 text-[10px] font-semibold text-[#3e184d]">
                        {record.fileType || "FILE"}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Bank
                        </p>

                        <p className="mt-1 flex items-center gap-1.5 truncate text-xs font-medium text-slate-700">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: getBankColor(record.bank),
                            }}
                          />

                          {record.bank || "Unknown bank"}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Date
                        </p>

                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-700">
                          <CalendarDays
                            size={13}
                            className="shrink-0 text-slate-400"
                          />

                          <span className="truncate">
                            {formatDate(record.scannedAt)}
                          </span>
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Time
                        </p>

                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-700">
                          <Clock3
                            size={13}
                            className="shrink-0 text-slate-400"
                          />

                          <span className="truncate">
                            {formatTime(record.scannedAt)}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-end justify-end">
                        <button
                          type="button"
                          onClick={() => requestDelete(record)}
                          title="Delete this record"
                          aria-label={`Delete ${record.fileName}`}
                          className="rounded-lg border border-red-100 bg-red-50 p-2 text-red-500 transition hover:bg-red-100 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet and Desktop Table */}
              <div className="relative mt-5 hidden min-w-0 rounded-xl border border-slate-200 shadow-xl shadow-slate-300/40 ring-1 ring-black/5 md:block">
                <div className="max-h-[65vh] max-w-full overflow-x-auto overflow-y-auto overscroll-auto">
                  <table className="min-w-[760px] table-auto text-left text-xs lg:w-full lg:text-sm">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500 lg:text-xs">
                      <tr>
                        <th className="w-[28%] px-3 py-3 font-semibold lg:px-4 lg:py-3.5">
                          File
                        </th>

                        <th className="w-[17%] px-3 py-3 font-semibold lg:px-4 lg:py-3.5">
                          Bank
                        </th>

                        <th className="w-[12%] px-3 py-3 font-semibold lg:px-4 lg:py-3.5">
                          Type
                        </th>

                        <th className="w-[16%] px-3 py-3 font-semibold lg:px-4 lg:py-3.5">
                          Date scanned
                        </th>

                        <th className="w-[14%] px-3 py-3 font-semibold lg:px-4 lg:py-3.5">
                          Time
                        </th>

                        <th className="w-[13%] px-3 py-3 text-right font-semibold lg:px-4 lg:py-3.5">
                          Actions
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredRecords.map((record) => (
                        <tr
                          key={record.firestoreId}
                          className="text-slate-700 transition hover:bg-slate-50"
                        >
                          <td className="max-w-[240px] px-3 py-3 lg:max-w-[260px] lg:px-4 lg:py-4">
                            <p
                              className="truncate font-semibold text-slate-900"
                              title={record.fileName}
                            >
                              {record.fileName}
                            </p>

                            <p className="mt-1 text-[10px] text-slate-500 lg:text-xs">
                              {record.transactionCount || 0} transactions
                            </p>
                          </td>

                          <td className="px-3 py-3 lg:px-4 lg:py-4">
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: getBankColor(record.bank),
                                }}
                              />

                              {record.bank || "Unknown bank"}
                            </span>
                          </td>

                          <td className="px-3 py-3 lg:px-4 lg:py-4">
                            <span className="whitespace-nowrap rounded-full bg-[#00A896]/10 px-2 py-1 text-[10px] font-semibold text-[#A01A7D] lg:px-2.5 lg:py-1 lg:text-xs">
                              {record.fileType || "FILE"}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 lg:px-4 lg:py-4">
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays
                                size={14}
                                className="shrink-0 text-slate-400 lg:size-[15px]"
                              />

                              {formatDate(record.scannedAt)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 lg:px-4 lg:py-4">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock3
                                size={14}
                                className="shrink-0 text-slate-400 lg:size-[15px]"
                              />

                              {formatTime(record.scannedAt)}
                            </span>
                          </td>

                          <td className="px-3 py-3 lg:px-4 lg:py-4">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => requestDelete(record)}
                                title="Delete this record"
                                aria-label={`Delete ${record.fileName}`}
                                className="rounded-lg border border-red-100 bg-red-50 p-1.5 text-red-500 transition hover:bg-red-100 hover:text-red-600 lg:p-2"
                              >
                                <Trash2
                                  size={15}
                                  className="lg:h-4 lg:w-4"
                                />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {recordPendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:items-center"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          aria-describedby="delete-dialog-description"
        >
          <div className="my-4 w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle size={20} />
              </div>

              <div className="min-w-0 flex-1">
                <h2
                  id="delete-dialog-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Delete this record?
                </h2>

                <p
                  id="delete-dialog-description"
                  className="mt-1 text-xs leading-5 text-slate-500"
                >
                  Are you sure you want to delete{" "}
                  <span
                    className="break-words font-semibold text-slate-700"
                    title={recordPendingDelete.fileName}
                  >
                    &quot;{recordPendingDelete.fileName}&quot;
                  </span>
                  ? This will permanently remove this history record. This
                  cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={cancelDelete}
                disabled={isDeleting}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/30 transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
              >
                <Trash2 size={14} />
                {isDeleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default History;