import React, { useMemo, useState } from "react";
import { AlertCircle, ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DataRow, DatasetProfile } from "../../types/datapilot";
import { CurrencyCode } from "../../types/mdia";
import {
  formatSmartMetric,
  runRootCauseAnalysis,
} from "../../lib/intelligenceEngine";

interface RootCausePanelProps {
  rows: DataRow[];
  profile: DatasetProfile;
  currency: CurrencyCode;
  darkMode: boolean;
}

export const RootCausePanel: React.FC<RootCausePanelProps> = ({
  rows,
  profile,
  currency,
  darkMode,
}) => {
  const [metricCol, setMetricCol] = useState<string>(
    profile.potentialTargetColumn || profile.numericColumns[0] || ""
  );
  const [segmentCol, setSegmentCol] = useState<string>(
    profile.categoricalColumns[0] || ""
  );
  const [dateCol, setDateCol] = useState<string>(profile.dateColumns[0] || "");
  const [agg, setAgg] = useState<"sum" | "avg">("sum");

  const result = useMemo(
    () => runRootCauseAnalysis(rows, profile, metricCol, segmentCol, dateCol || undefined, agg),
    [rows, profile, metricCol, segmentCol, dateCol, agg]
  );

  const axisColor = darkMode ? "#94A3B8" : "#64748B";
  const gridColor = darkMode ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.07)";
  const tooltipStyle = {
    backgroundColor: darkMode ? "#0F172A" : "#FFFFFF",
    border: `1px solid ${darkMode ? "#334155" : "#E2E8F0"}`,
    borderRadius: "8px",
    color: darkMode ? "#F1F5F9" : "#0F172A",
    fontSize: "12px",
  };

  if (profile.numericColumns.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 dark:text-slate-400">
        Upload a dataset with at least one numeric KPI column to run Root Cause Analysis.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs">
          <label className="text-slate-500 dark:text-slate-400">KPI</label>
          <select
            value={metricCol}
            onChange={(e) => setMetricCol(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {profile.numericColumns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="text-slate-500 dark:text-slate-400">Break down by</label>
          <select
            value={segmentCol}
            onChange={(e) => setSegmentCol(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {profile.categoricalColumns.length === 0 ? (
              <option value="">Overall</option>
            ) : (
              profile.categoricalColumns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))
            )}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="text-slate-500 dark:text-slate-400">Period</label>
          <select
            value={dateCol}
            onChange={(e) => setDateCol(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            <option value="">Record order split</option>
            {profile.dateColumns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md ml-auto">
          {(["sum", "avg"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAgg(m)}
              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                agg === m
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {m === "sum" ? "Sum" : "Average"}
            </button>
          ))}
        </div>
      </div>

      {!result ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
          Need at least 4 rows to compare historical periods and decompose segment changes.
        </div>
      ) : (
        <>
          {/* Historical Period Comparison Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Prior Period</p>
              <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatSmartMetric(result.previousTotal, metricCol, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate tabular-nums">
                {result.previousLabel} · {result.previousRowCount} rows
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Current Period</p>
              <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatSmartMetric(result.currentTotal, metricCol, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate tabular-nums">
                {result.currentLabel} · {result.currentRowCount} rows
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Net KPI Change</p>
              <p
                className={`mt-1 text-2xl font-display font-semibold tabular-nums inline-flex items-center gap-1 ${
                  result.totalDelta >= 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-700 dark:text-rose-400"
                }`}
              >
                {result.totalDelta >= 0 ? (
                  <ArrowUpRight className="w-5 h-5" />
                ) : (
                  <ArrowDownRight className="w-5 h-5" />
                )}
                {result.totalDelta >= 0 ? "+" : ""}
                {formatSmartMetric(result.totalDelta, metricCol, currency)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {result.totalDeltaPct !== null
                  ? `${result.totalDeltaPct >= 0 ? "+" : ""}${result.totalDeltaPct.toFixed(1)}% vs prior`
                  : "Prior baseline was 0"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Largest Driver</p>
              <p className="mt-1 text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                {result.segments[0]?.segment || "—"}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {result.segments[0]
                  ? `${result.segments[0].delta >= 0 ? "+" : ""}${formatSmartMetric(result.segments[0].delta, metricCol, currency)}`
                  : ""}
              </p>
            </div>
          </div>

          {/* Segment Contribution Chart + Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Segment Contribution to Change
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                Positive lifts (green) vs negative drags (red) in {metricCol}
              </p>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.segments.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: axisColor, fontSize: 10 }}
                      tickFormatter={(v) => formatSmartMetric(Number(v), metricCol, currency)}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="segment"
                      tick={{ fill: axisColor, fontSize: 10 }}
                      width={105}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine x={0} stroke={axisColor} strokeOpacity={0.5} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown) => [
                        formatSmartMetric(Number(v), metricCol, currency),
                        "Delta",
                      ]}
                    />
                    <Bar dataKey="delta" radius={[0, 4, 4, 0]}>
                      {result.segments.slice(0, 8).map((s) => (
                        <Cell
                          key={s.segment}
                          fill={s.delta >= 0 ? "#059669" : "#DC2626"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  Historical Decomposition Table ({result.segmentCol})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Exact arithmetic contribution and sample counts backing each finding
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-4 font-medium">Segment</th>
                      <th className="py-2 px-2 font-medium text-right">Prior</th>
                      <th className="py-2 px-2 font-medium text-right">Current</th>
                      <th className="py-2 px-2 font-medium text-right">Delta</th>
                      <th className="py-2 px-2 font-medium text-right">% Chg</th>
                      <th className="py-2 px-2 font-medium text-right">Shift Share</th>
                      <th className="py-2 px-4 font-medium text-right">Rows</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.segments.map((s) => (
                      <tr key={s.segment} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-2 px-4 font-medium text-slate-900 dark:text-white max-w-[170px] truncate">
                          {s.segment}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {formatSmartMetric(s.previous, metricCol, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatSmartMetric(s.current, metricCol, currency)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono tabular-nums font-medium ${
                            s.delta >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-700 dark:text-rose-400"
                          }`}
                        >
                          {s.delta >= 0 ? "+" : ""}
                          {formatSmartMetric(s.delta, metricCol, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {s.deltaPct !== null ? `${s.deltaPct >= 0 ? "+" : ""}${s.deltaPct.toFixed(1)}%` : "—"}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {s.contributionPct !== null ? `${s.contributionPct.toFixed(0)}%` : "—"}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-400">
                          {s.prevCount}→{s.curCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Correlation vs Causation + Limitations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                    Associated Numeric Drivers (Correlation ≠ Causation)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {result.correlationVsCausationNote}
                  </p>
                </div>
              </div>
              {result.correlations.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  No additional numeric columns had enough paired values to compute correlations with {metricCol}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs pt-1">
                  {result.correlations.map((c) => (
                    <div key={c.column} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {c.column}{" "}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            · {c.strength} · {c.significant ? "Significant (p < 0.05)" : "Not significant"}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{c.note}</p>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 shrink-0">
                        r={c.r.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                    Analytical Limitations & Evidence Notes
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Review before acting on large swings
                  </p>
                </div>
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
                {result.limitations.map((lim, i) => (
                  <li key={i} className="leading-relaxed">
                    • {lim}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
