import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function F1ModuleHub() {
  const [leaderboard, setLeaderboard] = useState([]);
  const [summary, setSummary] = useState({
    totalStalls: 0,
    totalGrossRevenue: 0,
    totalPlatformFees: 0,
    totalNetPayouts: 0,
    feePercent: 5,
  });
  const [disputes, setDisputes] = useState([]);
  const [statusMsg, setStatusMsg] = useState("");

  async function fetchF1Data() {
    try {
      const lbRes = await fetch("/api/f1/fairs/leaderboard");
      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setLeaderboard(lbData.leaderboard || []);
        setSummary(lbData.summary || summary);
      }
      const dpRes = await fetch("/api/f1/disputes/overview");
      if (dpRes.ok) {
        const dpData = await dpRes.json();
        setDisputes(dpData.reports || []);
      }
    } catch {
      setStatusMsg("Connect Express backend to view live F1 data.");
    }
  }

  useEffect(() => {
    fetchF1Data();
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <Link to="/portal" className="text-sm text-slate-400 hover:text-white">
          ← Back to overview
        </Link>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200">
          Branch F1 • Live Leaderboard &amp; Disputes
        </span>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-xs text-amber-200">
          {statusMsg}
        </div>
      )}

      {/* Feature 1: Live Stall Sales & Leaderboard */}
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
        <h2 className="text-2xl font-semibold text-white">Live Stall Sales &amp; Leaderboard</h2>
        <p className="mt-1 text-sm text-slate-400">
          Live revenue ranking, {summary.feePercent}% admin platform fee deduction, and club net payouts.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs uppercase text-slate-500">Gross Sales</p>
            <p className="mt-2 text-2xl font-semibold text-white">{summary.totalGrossRevenue} BDT</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs uppercase text-slate-500">Platform Fees ({summary.feePercent}%)</p>
            <p className="mt-2 text-2xl font-semibold text-rose-300">-{summary.totalPlatformFees} BDT</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs uppercase text-slate-500">Net Club Payouts</p>
            <p className="mt-2 text-2xl font-semibold text-emerald-300">{summary.totalNetPayouts} BDT</p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-3">Rank</th>
                <th className="py-3">Stall</th>
                <th className="py-3">Club</th>
                <th className="py-3">Gross</th>
                <th className="py-3">Fee</th>
                <th className="py-3">Net Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {leaderboard.map((row) => (
                <tr key={row.stallId}>
                  <td className="py-3 font-bold text-emerald-300">#{row.rank}</td>
                  <td className="py-3">{row.stallCode}</td>
                  <td className="py-3">{row.clubName}</td>
                  <td className="py-3">{row.grossSales} BDT</td>
                  <td className="py-3 text-rose-300">-{row.platformFee} BDT</td>
                  <td className="py-3 font-semibold text-emerald-300">{row.netPayout} BDT</td>
                </tr>
              ))}
              {leaderboard.length === 0 && (
                <tr>
                  <td colSpan="6" className="py-4 text-center text-slate-500">
                    No stall sales recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Feature 2: Reports, Disputes & Auto-Blocking */}
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
        <h2 className="text-2xl font-semibold text-white">Reports, Disputes &amp; Auto-Blocking</h2>
        <p className="mt-1 text-sm text-slate-400">
          24h post-pickup reporting • 3 upheld reports in 30 days = Seller suspension • 3 missed pickups = 7-day buyer block.
        </p>

        <div className="mt-5 space-y-3">
          {disputes.map((rep) => (
            <div key={rep.id} className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  {rep.orderRef} — {rep.reason}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-emerald-300">
                  {rep.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{rep.description}</p>
            </div>
          ))}
          {disputes.length === 0 && (
            <p className="text-sm text-slate-500">No active disputes.</p>
          )}
        </div>
      </section>
    </div>
  );
}