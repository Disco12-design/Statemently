import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import downArrowImage from "../assets/down-arrow.png";
import userImage from "../assets/user.png";
import { getHistory } from "../services/firestoreStorage";
import { useDashboardStats } from "../hooks/useDashboardStats";
import StatsGrid from "../components/dashboard/StatsGrid";
import HowItWorks from "../components/dashboard/HowItWorks";
import AnalyticsCharts from "../components/dashboard/AnalyticsCharts";
import RecentStatements from "../components/dashboard/RecentStatements";

function Dashboard({ user, justLoggedIn, onGreeted }) {
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const hasGreetedRef = useRef(false);
  const { bankDistribution, transactionTrend, totalTransactions } = useDashboardStats(records);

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

// Greet the user on first login
  useEffect(() => {
    if (!justLoggedIn || hasGreetedRef.current) return;

    hasGreetedRef.current = true;
    toast.success(`Welcome back, ${user?.name || "there"}!`);
    onGreeted?.();
  }, [justLoggedIn, onGreeted, user]);

  return (
    <div className="min-h-screen bg-slate-50 mt-10">
      <header className="flex h-11 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
          {user && (
            <p className="text-xs text-slate-500">
              Welcome back, {user.name || user.employeeID}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="flex items-center gap-2 rounded-lg p-1 mr-10 transition hover:bg-slate-100"
          aria-label="Open profile"
        >
          <img src={userImage} alt="Your profile" className="size-9 rounded-full object-cover" />
          <span className="hidden text-sm font-medium text-slate-700 md:block">Profile</span>
          <img src={downArrowImage} alt="" className="hidden size-3 object-contain md:block" />
        </button>
      </header>

      <StatsGrid
        statementCount={records.length}
        totalTransactions={totalTransactions}
        bankCount={bankDistribution.length}
      />

      <HowItWorks />

      <AnalyticsCharts bankDistribution={bankDistribution} transactionTrend={transactionTrend} />

      <RecentStatements
        records={records}
        onViewAll={() => navigate("/history")}
        onSelect={() => navigate("/history")}
      />
    </div>
  );
}

export default Dashboard;
