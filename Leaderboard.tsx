import React, { useEffect, useState } from "react";
import { LeaderboardEntry } from "../types";
import { Trophy, Medal, RefreshCw, Star, HelpCircle } from "lucide-react";

export default function Leaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLeaderboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/leaderboard");
      if (!res.ok) throw new Error("Failed to load leaderboards.");
      const data = await res.json();
      setEntries(data);
    } catch (err: any) {
      setError(err.message || "Error communicating with server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const getRankBadge = (pos: number) => {
    if (pos === 1) return <Trophy className="text-yellow-400 w-5 h-5 fill-yellow-400/20" />;
    if (pos === 2) return <Medal className="text-slate-300 w-5 h-5 fill-slate-300/20" />;
    if (pos === 3) return <Medal className="text-amber-600 w-5 h-5 fill-amber-600/10" />;
    return <span className="font-mono text-xs font-semibold text-slate-500 w-5 text-center">{pos}</span>;
  };

  return (
    <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col gap-5" id="leaderboard_container">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="text-yellow-500 w-5 h-5" />
          <h3 className="text-lg font-bold text-white tracking-tight">
            Championship Standings
          </h3>
        </div>
        <button
          onClick={fetchLeaderboard}
          disabled={loading}
          className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition"
          title="Refresh rankings"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {error ? (
        <div className="text-center py-6 text-sm text-red-400">
          {error}
        </div>
      ) : loading && entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3">
          <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-slate-400 font-medium">Fetching pilot leaderboard...</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl">
          <Star className="text-slate-700 w-8 h-8 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-slate-400">No race entries yet!</h4>
          <p className="text-xs text-slate-600 max-w-[200px] mx-auto mt-1">
            Be the first to complete a race and claim the top of the board!
          </p>
        </div>
      ) : (
        <div className="overflow-hidden border border-slate-800 rounded-xl bg-slate-950">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4 w-12 text-center">Pos</th>
                <th className="py-3 px-4">Pilot Name</th>
                <th className="py-3 px-4 text-right">Total Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {entries.map((entry) => (
                <tr
                  key={entry.position + entry.name}
                  className="hover:bg-slate-900/40 transition group"
                >
                  <td className="py-3 px-4 flex items-center justify-center">
                    {getRankBadge(entry.position)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-200 group-hover:text-white transition">
                        {entry.name}
                      </span>
                      {entry.isGuest ? (
                        <span className="px-1.5 py-0.5 bg-slate-800 text-[9px] text-slate-500 font-bold rounded uppercase">
                          Guest
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-blue-500/10 text-[9px] text-blue-400 font-bold rounded uppercase border border-blue-500/10">
                          PRO
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-sm font-black text-blue-400 group-hover:text-blue-300 transition font-mono">
                      {entry.score.toLocaleString()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-start gap-2 bg-slate-950 p-3 rounded-lg border border-slate-800">
        <HelpCircle size={14} className="text-slate-500 flex-shrink-0 mt-0.5" />
        <div className="text-[10px] text-slate-500 leading-normal">
          <strong>PRO Standings</strong> are cumulative lifetime stats accumulated by registered pilots. <strong>Guest Standings</strong> represent high-score entries of single individual runs.
        </div>
      </div>
    </div>
  );
}
