function StatsGrid({ statementCount, totalTransactions, bankCount }) {
  const stats = [
    { label: "Statements", value: statementCount, color: "text-[#A01A7D]" },
    { label: "Transactions", value: totalTransactions, color: "text-emerald-600" },
    { label: "Banks used", value: bankCount, color: "text-orange-600" },
  ];

  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="grid gap-4 p-5 sm:grid-cols-3 xl:p-8">
        {stats.map((stat) => (
          <article key={stat.label} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p className={`mt-2 text-3xl font-bold ${stat.color}`}>{stat.value}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export default StatsGrid;
