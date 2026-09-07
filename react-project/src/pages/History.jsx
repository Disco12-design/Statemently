import { useEffect, useMemo, useState } from "react";
import {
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

function History() {
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState("");
  const [selectedRecord, setSelectedRecord] = useState(null);

  useEffect(() => {
    // Subscribe to real-time updates from Firestore
    const unsubscribe = getHistory((data) => {
      setRecords(data);
    });

    // Cleanup subscription on unmount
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
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Unknown date"
      : date.toLocaleDateString("en-ZA", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  };

  const formatTime = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Unknown time"
      : date.toLocaleTimeString("en-ZA", {
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  const removeRecord = async (record) => {
    try {
      // Use firestoreId for deletion (Firestore document ID)
      await deleteHistoryEntry(record.firestoreId);
      setRecords((currentRecords) =>
        currentRecords.filter((item) => item.firestoreId !== record.firestoreId),
      );
      if (selectedRecord?.firestoreId === record.firestoreId) {
        setSelectedRecord(null);
      }
      toast.success(`"${record.fileName}" was deleted`);
    } catch (error) {
      console.error("Delete error:", error);
      toast.error(`Failed to delete "${record.fileName}"`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Scanned statements
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Find scanned bank statements and preview the saved PDF documents.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Your documents</h2>
              <p className="mt-1 text-xs text-slate-500">
                {filteredRecords.length} of {records.length} documents
              </p>
            </div>
            <label className="relative block w-full md:max-w-sm">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search file, bank or type"
                className="w-full rounded-xl border border-[#F59E0B] py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 px-6 py-14 text-center">
              <FileText size={30} className="mx-auto text-slate-400" />
              <h3 className="mt-3 text-sm font-semibold text-[#A01A7D]">
                {records.length
                  ? "No matching documents"
                  : "No scanned documents yet"}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {records.length
                  ? "Try a different search."
                  : "Process a bank statement in Reader and it will appear here."}
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-190 text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-3 font-semibold">File</th>
                    <th className="px-3 py-3 font-semibold">Bank</th>
                    <th className="px-3 py-3 font-semibold">Type</th>
                    <th className="px-3 py-3 font-semibold">Date scanned</th>
                    <th className="px-3 py-3 font-semibold">Time</th>
                    <th className="px-3 py-3 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((record) => (
                    <tr
                      key={record.id}
                      className="text-slate-700 hover:bg-slate-50"
                    >
                      <td className="max-w-65 px-3 py-4">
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
                      <td className="px-3 py-4">
                        {record.bank || "Unknown bank"}
                      </td>
                      <td className="px-3 py-4">
                        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                          {record.fileType || "FILE"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={15} className="text-slate-400" />
                          {formatDate(record.scannedAt)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 size={15} className="text-slate-400" />
                          {formatTime(record.scannedAt)}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedRecord(record)}
                            title="Preview document"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye size={15} className="text-[#00A896]" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecord(record)}
                            title="Delete document history"
                            aria-label={`Delete ${record.fileName}`}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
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
          )}
        </div>
      </div>

      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Document preview"
        >
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-slate-900">
                  {selectedRecord.fileName}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedRecord.bank} · {selectedRecord.fileType} ·{" "}
                  {formatDate(selectedRecord.scannedAt)}{" "}
                  {formatTime(selectedRecord.scannedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close preview"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            {selectedRecord.fileDataUrl &&
            (selectedRecord.fileType === "PDF" ||
              selectedRecord.fileMimeType === "application/pdf") ? (
              <iframe
                title={`PDF preview of ${selectedRecord.fileName}`}
                src={selectedRecord.fileDataUrl}
                className="h-[70vh] w-full bg-slate-100"
              />
            ) : (
              <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap bg-slate-950 p-5 text-xs leading-6 text-slate-200">
                {selectedRecord.previewText ||
                  "No preview was saved for this document."}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default History;