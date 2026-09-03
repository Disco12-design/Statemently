import { LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

const tooltipStyle = {
  backgroundColor: "#0f172a",
  border: "1px solid rgba(148, 163, 184, 0.35)",
  borderRadius: "12px",
  boxShadow: "0 12px 30px rgba(15, 23, 42, 0.18)",
  color: "#fff",
};

const BANK_GRADIENTS = [
  ["#4f46e5", "#7c3aed"],
  ["#10b981", "#34d399"],
  ["#06b6d4", "#22d3ee"],
  ["#f59e0b", "#fbbf24"],
  ["#ef4444", "#f87171"],
];

function AnalyticsCharts({ bankDistribution, transactionTrend }) {
  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="p-5 xl:p-8">
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-slate-900">Analytics</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-700">+12.4% profit</span>
            <span className="rounded-full bg-indigo-100 px-2.5 py-1 font-semibold text-[#A01A7D]">This month</span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Bank Distribution</h3>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Portfolio
              </span>
            </div>

            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <defs>
                  {BANK_GRADIENTS.map(([from, to], index) => (
                    <linearGradient key={`bank-${index}`} id={`bank-${index}`} x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor={from} />
                      <stop offset="100%" stopColor={to} />
                    </linearGradient>
                  ))}
                </defs>
                <Pie
                  data={bankDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}%`}
                  outerRadius={82}
                  innerRadius={42}
                  fill="#8884d8"
                  dataKey="value"
                  stroke="#f8fafc"
                  strokeWidth={3}
                >
                  {BANK_GRADIENTS.map((_, index) => (
                    <Cell key={`bank-cell-${index}`} fill={`url(#bank-${index})`} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => `${value}%`} contentStyle={tooltipStyle} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Transaction Trend</h3>
              <span className="text-xs font-medium text-emerald-600">Upward trend</span>
            </div>

            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={transactionTrend}>
                <defs>
                  <linearGradient id="line-transactions" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#4f46e5" />
                    <stop offset="100%" stopColor="#7c3aed" />
                  </linearGradient>
                  <linearGradient id="line-statements" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" stroke="#64748b" tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: "#f8fafc" }} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="transactions"
                  stroke="url(#line-transactions)"
                  strokeWidth={3}
                  dot={{ fill: "#4f46e5", r: 4 }}
                  activeDot={{ r: 7, fill: "#312e81" }}
                  name="Transactions"
                />
                <Line
                  type="monotone"
                  dataKey="statements"
                  stroke="url(#line-statements)"
                  strokeWidth={3}
                  dot={{ fill: "#10b981", r: 4 }}
                  activeDot={{ r: 7, fill: "#065f46" }}
                  name="Statements"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}

export default AnalyticsCharts;
