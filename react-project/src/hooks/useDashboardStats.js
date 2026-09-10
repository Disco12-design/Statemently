import { useMemo } from "react";

// Derives bank distribution, transaction trend, and totals from statement history records.
export function useDashboardStats(records) {
  return useMemo(() => {
    const bankCounts = records.reduce((counts, record) => {
      const bank = record.bank || "Unknown bank";
      counts[bank] = (counts[bank] || 0) + 1;
      return counts;
    }, {});

    const bankDistribution = Object.entries(bankCounts).map(([name, value]) => ({
      name,
      value,
    }));

    // Compute transaction trend by day

    const trendByDay = records.reduce((counts, record) => {
      const date = record.scannedAt?.toDate?.() || new Date(record.scannedAt);
      if (Number.isNaN(date.getTime())) return counts;

      const key = date.toISOString().slice(0, 10);
      counts[key] = counts[key] || {
        date: date.toLocaleDateString("en-ZA", { day: "2-digit", month: "short" }),
        transactions: 0,
        statements: 0,
      };
      counts[key].statements += 1;
      counts[key].transactions += Number(record.transactionCount) || 0;
      return counts;
    }, {});

    // Return the computed dashboard statistics
    return {
      bankDistribution,
      transactionTrend: Object.keys(trendByDay).sort().slice(-8).map((key) => trendByDay[key]),
      totalTransactions: records.reduce((total, record) => total + (Number(record.transactionCount) || 0), 0),
    };
  }, [records]);
}
