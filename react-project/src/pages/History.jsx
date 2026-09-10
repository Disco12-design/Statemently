import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  Eye,
  FileText,
  Search,
  Trash2,
  X,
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
  const [selectedRecord, setSelectedRecord] = useState(null);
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
      [record.fileName, record.fileType, record.bank, record.scannedAt].some(
        (value) =>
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

      if (selectedRecord?.firestoreId === record.firestoreId) {
        setSelectedRecord(null);
      }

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
    <div className="min-h-screen bg-white-500 px-3 py-4 sm:px-5 sm:py-6 md:px-8 md:py-8">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="mb-6 flex items-center gap-3 sm:mb-8">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#D97706] text-white shadow-md shadow-[#D97706]/30 sm:size-12">
            <FileText size={22} />
          </div>

          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl md:text-3xl">
              Scanned statements
            </h1>

            <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-500 sm:text-sm">
              Find scanned bank statements and preview the saved PDF documents.
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-300/40 ring-1 ring-black/5 sm:p-5 md:p-6">
          {/* Card Header */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Your documents</h2>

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
              {/* ================= MOBILE CARDS ================= */}
              <div className="mt-5 space-y-3 md:hidden">
                {filteredRecords.map((record) => (
                  <div
                    key={record.firestoreId}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-md shadow-slate-200/70 transition-shadow hover:shadow-lg"
                  >
                    {/* File */}
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 py-3  items-center justify-center rounded-full bg-[#00A896]/10">
                        <FileText size={20} className="text-[#f1eff1] bg-[#F59E0B]" />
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

                    {/* Details */}
                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                      <div>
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

                      <div>
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Date
                        </p>

                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-700">
                          <CalendarDays
                            size={13}
                            className="shrink-0 text-slate-400"
                          />
                          {formatDate(record.scannedAt)}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          Time
                        </p>

                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-700">
                          <Clock3
                            size={13}
                            className="shrink-0 text-slate-400"
                          />
                          {formatTime(record.scannedAt)}
                        </p>
                      </div>

                      <div className="flex items-end justify-end">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedRecord(record)}
                            title="Preview document"
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#00A896]/30 bg-[#00A896]/10 px-3 py-2 text-xs font-semibold text-[#00A896] transition hover:bg-[#00A896]/20"
                          >
                            <Eye size={15} />
                            Preview
                          </button>

                          <button
                            type="button"
                            onClick={() => requestDelete(record)}
                            title="Delete document history"
                            aria-label={`Delete ${record.fileName}`}
                            className="rounded-lg border border-red-100 bg-red-50 p-2 text-red-500 transition hover:bg-red-100 hover:text-red-600"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ================= TABLE ================= */}
              <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200 shadow-xl shadow-slate-300/40 ring-1 ring-black/5 md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-190 text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3.5 font-semibold">File</th>

                        <th className="px-4 py-3.5 font-semibold">Bank</th>

                        <th className="px-4 py-3.5 font-semibold">Type</th>

                        <th className="px-4 py-3.5 font-semibold">
                          Date scanned
                        </th>

                        <th className="px-4 py-3.5 font-semibold">Time</th>

                        <th className="px-4 py-3.5 text-right font-semibold">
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
                          <td className="max-w-65 px-4 py-4">
                            <p
                              className="truncate font-semibold text-slate-900"
                              title={record.fileName}
                            >
                              {record.fileName}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {record.transactionCount || 0} transactions
                            </p>
                          </td>

                          <td className="px-4 py-4">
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

                          <td className="px-4 py-4">
                            <span className="rounded-full bg-[#00A896]/10 px-2.5 py-1 text-xs font-semibold text-[#A01A7D]">
                              {record.fileType || "FILE"}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays
                                size={15}
                                className="text-slate-400"
                              />
                              {formatDate(record.scannedAt)}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock3 size={15} className="text-slate-400" />
                              {formatTime(record.scannedAt)}
                            </span>
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(record)}
                                title="Preview document"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#00A896]/30 bg-[#00A896]/10 px-2.5 py-2 text-xs font-semibold text-[#00A896] transition hover:bg-[#00A896]/20"
                              >
                                <Eye size={15} />
                                Preview
                              </button>

                              <button
                                type="button"
                                onClick={() => requestDelete(record)}
                                title="Delete document history"
                                aria-label={`Delete ${record.fileName}`}
                                className="rounded-lg border border-red-100 bg-red-50 p-2 text-red-500 transition hover:bg-red-100 hover:text-red-600"
                              >
                                <Trash2 size={16} />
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

      {/* ================= PREVIEW MODAL ================= */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Document preview"
        >
          <div className="flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl">
            {/* Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3 py-3 sm:px-5 sm:py-4">
              <div className="min-w-0 flex-1">
                <h2
                  className="truncate text-sm font-semibold text-slate-900 sm:text-base"
                  title={selectedRecord.fileName}
                >
                  {selectedRecord.fileName}
                </h2>

                <p className="mt-1 flex items-center gap-1.5 truncate text-[10px] text-slate-500 sm:text-xs">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: getBankColor(selectedRecord.bank),
                    }}
                  />
                  {selectedRecord.bank || "Unknown bank"} ·{" "}
                  {selectedRecord.fileType || "FILE"} ·{" "}
                  {formatDate(selectedRecord.scannedAt)}{" "}
                  {formatTime(selectedRecord.scannedAt)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close preview"
                className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {/* Preview */}
            <div className="min-h-0 flex-1">
              {selectedRecord.fileDataUrl &&
              (selectedRecord.fileType === "PDF" ||
                selectedRecord.fileMimeType === "application/pdf") ? (
                <iframe
                  title={`PDF preview of ${selectedRecord.fileName}`}
                  src={selectedRecord.fileDataUrl}
                  className="h-[calc(96vh-70px)] min-h-100 w-full bg-slate-100 sm:h-[calc(90vh-80px)]"
                />
              ) : (
                <pre className="h-full max-h-[calc(96vh-70px)] overflow-auto whitespace-pre-wrap wrap-break-word bg-slate-950 p-3 text-[11px] leading-5 text-slate-200 sm:max-h-[calc(90vh-80px)] sm:p-5 sm:text-xs sm:leading-6">
                  {selectedRecord.previewText ||
                    "No preview was saved for this document."}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {recordPendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm delete"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle size={20} />
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-slate-900">
                  Delete this statement?
                </h2>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Are you sure you want to delete{" "}
                  <span
                    className="wrap-break-word font-semibold text-slate-700"
                    title={recordPendingDelete.fileName}
                  >
                    "{recordPendingDelete.fileName}"
                  </span>
                  ? This will permanently remove the statement and its
                  transactions. This can't be undone.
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
