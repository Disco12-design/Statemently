import { useEffect, useRef, useState } from "react";
import uploadImage from "../../assets/upload.png";

const MAX_FILE_SIZE_MB = 20;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

function UploadPanel({ onAnalyze }) {
  const fileInput = useRef(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    // Check file size
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`File is too large. Maximum size is ${MAX_FILE_SIZE_MB} MB. Your file is ${(file.size / (1024 * 1024)).toFixed(2)} MB.`);
      setPreviewUrl("");
      setPreviewName("");
      if (fileInput.current) {
        fileInput.current.value = "";
      }
      return;
    }

    // Check MIME type
    if (file.type !== "application/pdf") {
      setError("Only PDF files are allowed. Please select a file with a .pdf extension.");
      setPreviewUrl("");
      setPreviewName("");
      if (fileInput.current) {
        fileInput.current.value = "";
      }
      return;
    }

    // Check PDF signature (magic bytes)
    const reader = new FileReader();
    reader.onload = (e) => {
      const arr = new Uint8Array(e.target.result).subarray(0, 4);
      const header = String.fromCharCode(...arr);
      
      if (header !== "%PDF") {
        setError("This file does not appear to be a valid PDF. Please check the file and try again.");
        setPreviewUrl("");
        setPreviewName("");
        if (fileInput.current) {
          fileInput.current.value = "";
        }
        return;
      }

      // All checks passed, proceed with preview
      setError("");
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }

      setPreviewUrl(URL.createObjectURL(file));
      setPreviewName(file.name);
    };

    reader.onerror = () => {
      setError("Could not read the file. Please try again.");
      setPreviewUrl("");
      setPreviewName("");
      if (fileInput.current) {
        fileInput.current.value = "";
      }
    };

    reader.readAsArrayBuffer(file.slice(0, 4));
  };

  const clearPreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl("");
    setPreviewName("");
    setError("");
    if (fileInput.current) {
      fileInput.current.value = "";
    }
  };

  return (
    <section className="p-5 xl:p-8">
      <article className="mx-auto max-w-375">
        <h2 className="text-base font-bold text-slate-900">Upload Bank Statement</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Upload a PDF bank statement to extract and organize transaction data.
        </p>

        <div className={`relative mt-4 rounded-xl border bg-white p-4 text-center shadow-sm ${previewUrl ? "border-slate-200" : "border-dashed border-[#00A896]"}`}>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={handleFileSelect}
          />
          {previewUrl ? (
            <>
              <button
                type="button"
                onClick={clearPreview}
                className="absolute right-2 top-2 rounded-md px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                Clear
              </button>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                <iframe
                  title={`Preview of ${previewName}`}
                  src={previewUrl}
                  className="h-[65vh] min-h-140 w-full bg-slate-100 sm:h-[72vh]"
                />
              </div>
              <button
                type="button"
                onClick={onAnalyze}
                className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
              >
                Analyze in Reader
              </button>
            </>
          ) : (
            <>
              <div className="mx-auto flex size-12 items-center justify-center rounded-xl">
                <img src={uploadImage} alt="" className="size-8 object-contain" />
              </div>
              <p className="mt-4 text-sm font-semibold text-slate-800">Drag and drop your PDF here</p>
              <p className="mt-1 text-xs text-slate-500">or choose a file from your device</p>
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="mt-4 rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#D97706]"
              >
                Choose PDF File
              </button>
            </>
          )}
          {!previewUrl && (
            <p className="mt-4 text-[10px] text-slate-500">
              Supported format: PDF <span className="mx-1">•</span> Maximum file size: 20 MB
            </p>
          )}
        </div>
        {error && (
          <p className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
        <p className="mt-3 text-[10px] leading-4 text-slate-500">
          Your document is processed securely and never stored as raw files. It is used to
          extract transactions, organize statements, and export information for your records.
        </p>
      </article>
    </section>
  );
}

export default UploadPanel;
