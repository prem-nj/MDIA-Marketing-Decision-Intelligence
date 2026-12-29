import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import { DatasetProfile, DatasetRecord, NavSection } from "../types/datapilot";
import { DynamicChart } from "./DynamicChart";

interface ProfilingViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  darkMode: boolean;
  onNavigate: (section: NavSection) => void;
}

export const ProfilingView: React.FC<ProfilingViewProps> = ({
  dataset,
  profile,
  darkMode,
  onNavigate,
}) => {
  const [selectedColName, setSelectedColName] = useState<string>(profile.columns[0]?.name || "");
  const [filterRole, setFilterRole] = useState<"all" | "metric" | "dimension" | "date">("all");

  const filteredCols = profile.columns.filter((c) =>
    filterRole === "all" ? true : c.role === filterRole
  );
  const selectedCol =
    profile.columns.find((c) => c.name === selectedColName) || profile.columns[0];

  const corrColor = (r: number) => {
    const abs = Math.abs(r);
    if (abs >= 0.7) return r > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
    if (abs >= 0.4) return r > 0 ? "text-blue-700 dark:text-blue-400" : "text-amber-700 dark:text-amber-400";
    return "text-slate-500 dark:text-slate-400";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {dataset.name} · Active version v{dataset.currentVersion}
          </p>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Automated Data Profiling
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("preprocessing")}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Review Cleaning Proposals
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Records", val: profile.rowCount.toLocaleString(), sub: `${profile.numericColumns.length} numeric cols` },
          { label: "Total Columns", val: String(profile.columnCount), sub: `${profile.categoricalColumns.length} cat · ${profile.dateColumns.length} date` },
          { label: "Missing Cells", val: `${profile.missingPct.toFixed(1)}%`, sub: `${profile.missingCellCount.toLocaleString()} null values` },
          { label: "Duplicates", val: `${profile.duplicatePct.toFixed(1)}%`, sub: `${profile.exactDuplicateCount} exact · ${profile.duplicateIdCount} dup IDs` },
          { label: "Data Quality Score", val: `${profile.quality.overallScore}/100`, sub: `${profile.outlierCellCount} IQR outliers flagged` },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{m.label}</p>
            <p className="mt-1.5 text-xl font-display font-semibold text-slate-900 dark:text-white tabular-nums">
              {m.val}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{m.sub}</p>
          </div>
        ))}
      </div>

      {/* Transparent Scoring Methodology */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
          Quality Score Methodology
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
          {profile.quality.methodology}
        </p>
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {[
            { name: "Completeness (35%)", score: profile.quality.completenessScore },
            { name: "Uniqueness (25%)", score: profile.quality.uniquenessScore },
            { name: "Format Consistency (20%)", score: profile.quality.consistencyScore },
            { name: "Outlier Stability (20%)", score: profile.quality.outlierScore },
          ].map((dim) => (
            <div key={dim.name} className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-300">{dim.name}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {dim.score}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    dim.score >= 85 ? "bg-emerald-600" : dim.score >= 65 ? "bg-amber-500" : "bg-rose-500"
                  }`}
                  style={{ width: `${dim.score}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        {profile.potentialTargetColumn && (
          <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Detected potential target variable: <strong className="text-slate-800 dark:text-slate-200">{profile.potentialTargetColumn}</strong>
            {profile.potentialDuplicateTxCount > 0 && (
              <> · {profile.potentialDuplicateTxCount} potential near-duplicate transactions flagged</>
            )}
          </p>
        )}
      </div>

      {/* Column Table + Distribution Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Column-Level Profile
            </h2>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(["all", "metric", "dimension", "date"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setFilterRole(r)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md capitalize cursor-pointer ${
                    filterRole === r
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Column</th>
                  <th className="px-3 py-2.5 font-medium">Type</th>
                  <th className="px-3 py-2.5 font-medium text-right">Missing</th>
                  <th className="px-3 py-2.5 font-medium text-right">Unique</th>
                  <th className="px-4 py-2.5 font-medium text-right">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCols.map((col) => {
                  const issueCount =
                    col.missingCount +
                    (col.iqrOutlierCount || 0) +
                    (col.whitespaceIssueCount || 0) +
                    (col.casingIssueCount || 0) +
                    (col.type === "currency" ? col.currencyCount || 0 : 0) +
                    (col.type === "percentage" ? col.percentCount || 0 : 0);
                  const active = selectedCol?.name === col.name;
                  return (
                    <tr
                      key={col.name}
                      onClick={() => setSelectedColName(col.name)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? "bg-blue-50/60 dark:bg-blue-950/30"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/30"
                      }`}
                    >
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">{col.name}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">{col.type}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {col.missingPct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {col.uniqueCount.toLocaleString()}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                          issueCount > 0
                            ? "text-amber-600 dark:text-amber-400 font-medium"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {issueCount > 0 ? issueCount : "Clean"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Column Distribution & Statistical Summary */}
        {selectedCol && (
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedCol.type} · {selectedCol.role}
              </p>
              <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                {selectedCol.name}
              </h3>
            </div>

            {selectedCol.role === "metric" && selectedCol.histogram ? (
              <>
                <DynamicChart
                  chartType="histogram"
                  rows={selectedCol.histogram.map((b) => ({ label: b.label, value: b.count }))}
                  xKey="label"
                  yKey="value"
                  xLabel={selectedCol.name}
                  yLabel="Frequency"
                  darkMode={darkMode}
                  height={210}
                />
                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  {[
                    { k: "Min", v: selectedCol.min?.toFixed(2) },
                    { k: "Q1", v: selectedCol.q1?.toFixed(2) },
                    { k: "Median", v: selectedCol.median?.toFixed(2) },
                    { k: "Mean", v: selectedCol.mean?.toFixed(2) },
                    { k: "Q3", v: selectedCol.q3?.toFixed(2) },
                    { k: "Max", v: selectedCol.max?.toFixed(2) },
                    { k: "Std Dev", v: selectedCol.stdDev?.toFixed(2) },
                    { k: "Skewness", v: selectedCol.skewness?.toFixed(2) },
                    { k: "IQR Outliers", v: String(selectedCol.iqrOutlierCount ?? 0) },
                  ].map((s) => (
                    <div key={s.k}>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px]">{s.k}</p>
                      <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {s.v ?? "—"}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : selectedCol.topValues ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Top Observed Values
                </p>
                {selectedCol.topValues.slice(0, 7).map((tv) => (
                  <div key={tv.value} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-800 dark:text-slate-200 truncate max-w-[65%]">
                        "{tv.value}"
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {tv.count} ({tv.percent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-blue-600" style={{ width: `${tv.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                <p>Sample values: {selectedCol.sampleValues.join(", ")}</p>
                {selectedCol.dateFormatVariants && (
                  <p>Detected formats: {selectedCol.dateFormatVariants.join(", ")}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Statistically Tested Correlation Relationships */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Pairwise Numeric Correlations (Two-Tailed Test)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Statistical significance is only flagged when p &lt; 0.05 and n ≥ 10. Correlation does not imply causation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5 font-medium">Variable Pair</th>
                <th className="px-4 py-2.5 font-medium text-right">Pearson r</th>
                <th className="px-4 py-2.5 font-medium">Strength</th>
                <th className="px-4 py-2.5 font-medium text-right">Sample (n)</th>
                <th className="px-4 py-2.5 font-medium text-right">p-value</th>
                <th className="px-5 py-2.5 font-medium text-right">Statistically Significant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.correlations.slice(0, 12).map((c, idx) => (
                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-white">
                    {c.colA} ↔ {c.colB}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${corrColor(c.r)}`}>
                    {c.r > 0 ? `+${c.r.toFixed(3)}` : c.r.toFixed(3)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{c.strength}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {c.sampleSize}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {c.pValue < 0.0001 ? "< 0.0001" : c.pValue.toFixed(4)}
                  </td>
                  <td className="px-5 py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {c.significant ? "Yes (p < 0.05)" : "No"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
