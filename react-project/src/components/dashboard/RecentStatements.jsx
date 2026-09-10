function RecentStatements({ records, onViewAll, onSelect }) {
  return (
    <section className="bg-slate-50 p-5 xl:p-8">
      <div className="mx-auto max-w-375 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Recent statements</h2>
            <p className="mt-1 text-xs text-slate-500">Your latest analyzed documents.</p>
          </div>
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-[#A01A7D] hover:text-[#A01A7D]/80"
          >
            View history
          </button>
        </div>

        {records.length === 0 ? (
          <p className="mt-5 rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No statements have been analyzed yet.
          </p>
        ) : (
          <div className="mt-5 divide-y divide-slate-100">
            {records.slice(0, 5).map((record) => (
              <button
                key={record.firestoreId}
                type="button"
                onClick={() => onSelect(record)}
                className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-slate-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800">{record.fileName}</span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {record.bank || "Unknown bank"} · {record.transactionCount || 0} transactions
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-400">{record.fileType || "FILE"}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default RecentStatements;