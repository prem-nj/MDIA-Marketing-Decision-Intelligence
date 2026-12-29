import React, { useMemo, useState } from "react";
import { ArrowRight, Plus, Presentation, ShieldCheck, Upload } from "lucide-react";
import {
  CustomGoal,
  DatasetProfile,
  DatasetRecord,
  DecisionRecord,
  InsightItem,
  NavSection,
  SavedChart,
} from "../types/datapilot";
import { computeAdaptiveKPIs } from "../lib/insightsEngine";
import { executeQueryPlan, formatMetricValue } from "../lib/queryEngine";
import { tryParseNumber } from "../lib/dataEngine";
import { DynamicChart } from "./DynamicChart";

interface OverviewViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  insights: InsightItem[];
  decisions: DecisionRecord[];
  savedCharts: SavedChart[];
  goals: CustomGoal[];
  darkMode: boolean;
  onNavigate: (section: NavSection) => void;
  onUploadClick: () => void;
  onAddGoal: (goal: Omit<CustomGoal, "id" | "datasetId">) => void;
  onDeleteGoal: (id: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  dataset,
  profile,
  insights,
  decisions,
  savedCharts,
  goals,
  darkMode,
  onNavigate,
  onUploadClick,
  onAddGoal,
  onDeleteGoal,
}) => {
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalLabel, setGoalLabel] = useState("");
  const [goalCol, setGoalCol] = useState(profile.numericColumns[0] || "");
  const [goalAgg, setGoalAgg] = useState<"sum" | "avg" | "count" | "max">("sum");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalUnit, setGoalUnit] = useState("$");

  const currentRows = useMemo(() => {
    const v = dataset.versions.find((ver) => ver.version === dataset.currentVersion);
    return v ? v.rows : dataset.rawRows;
  }, [dataset]);

  const kpis = useMemo(() => computeAdaptiveKPIs(currentRows, profile), [currentRows, profile]);
  const pendingOps = dataset.proposals.filter((p) => p.status === "pending").length;
  const approvedOps = dataset.proposals.filter((p) => p.status === "approved").length;
  const rawScore = dataset.rawProfile.quality.overallScore;
  const curScore = profile.quality.overallScore;
  const scoreDelta = curScore - rawScore;

  const trendResult = useMemo(() => {
    const dateCol = profile.dateColumns[0];
    const metricCol = profile.potentialTargetColumn || profile.numericColumns[0];
    if (!dateCol || !metricCol) return null;
    return executeQueryPlan(
      {
        intent: "trend",
        title: `Monthly ${metricCol.replace(/_/g, " ")}`,
        reasoning: "Automatic chronological overview trend.",
        groupBy: dateCol,
        dateGrain: "month",
        metric: metricCol,
        aggregation: "sum",
        chartType: "area",
        sortBy: "label",
        sortOrder: "asc",
        followUpSuggestions: [],
      },
      currentRows,
      profile
    );
  }, [currentRows, profile]);

  const segmentResult = useMemo(() => {
    const catCol = profile.categoricalColumns[0];
    const metricCol = profile.potentialTargetColumn || profile.numericColumns[0];
    if (!catCol || !metricCol) return null;
    return executeQueryPlan(
      {
        intent: "ranking",
        title: `${metricCol.replace(/_/g, " ")} by ${catCol.replace(/_/g, " ")}`,
        reasoning: "Top segments contributing to the primary metric.",
        groupBy: catCol,
        metric: metricCol,
        aggregation: "sum",
        chartType: "bar",
        sortBy: "value",
        sortOrder: "desc",
        limit: 6,
        followUpSuggestions: [],
      },
      currentRows,
      profile
    );
  }, [currentRows, profile]);

  const pinnedCharts = savedCharts.filter((c) => c.datasetId === dataset.id && c.pinnedToDashboard);

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numTarget = Number(goalTarget);
    if (!goalLabel.trim() || !goalCol || !Number.isFinite(numTarget) || numTarget <= 0) return;
    onAddGoal({
      label: goalLabel.trim(),
      column: goalCol,
      aggregation: goalAgg,
      targetValue: numTarget,
      unit: goalUnit,
    });
    setGoalLabel("");
    setGoalTarget("");
    setShowGoalForm(false);
  };

  const evaluateGoal = (g: CustomGoal) => {
    const vals = currentRows.map((r) => tryParseNumber(r[g.column])).filter((n): n is number => n !== null);
    if (vals.length === 0) return 0;
    if (g.aggregation === "count") return vals.length;
    if (g.aggregation === "max") return Math.max(...vals);
    const sum = vals.reduce((a, b) => a + b, 0);
    return g.aggregation === "avg" ? sum / vals.length : sum;
  };

  return (
    <div className="space-y-6">
      {/* Executive Header Strip */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {dataset.name} · Version {dataset.currentVersion} · {profile.rowCount.toLocaleString()} records · {profile.columnCount} columns
          </p>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Executive Overview
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Dataset
          </button>
          <button
            type="button"
            onClick={() => onNavigate("reports")}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Presentation className="w-3.5 h-3.5" />
            Generate Presentation
          </button>
        </div>
      </div>

      {/* Pipeline Progress Banner (quiet, functional) */}
      {pendingOps > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <span className="font-semibold">{pendingOps} proposed cleaning operations</span> await your review before finalizing lineage.
              Current quality score is <span className="font-mono tabular-nums font-semibold">{curScore}/100</span>
              {scoreDelta > 0 ? ` (+${scoreDelta} from raw)` : ""}.
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("preprocessing")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Studio
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Adaptive 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {kpi.label}
            </p>
            <p className="mt-2 text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {kpi.value}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              {kpi.delta && (
                <span
                  className={
                    kpi.deltaPositive === false
                      ? "font-medium text-rose-600 dark:text-rose-400 tabular-nums"
                      : "font-medium text-emerald-600 dark:text-emerald-400 tabular-nums"
                  }
                >
                  {kpi.delta}
                </span>
              )}
              {kpi.delta && <span aria-hidden="true">·</span>}
              <span className="truncate">{kpi.subtext}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                {trendResult ? trendResult.plan.title : "Distribution Overview"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {trendResult
                  ? `${trendResult.headlineFormatted} · Chronological monthly sum`
                  : "Upload a dataset with a date column to track period trends"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("analyst")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ask AI Analyst
            </button>
          </div>
          {trendResult ? (
            <DynamicChart
              chartType="area"
              rows={trendResult.rows}
              xKey={trendResult.xKey}
              yKey={trendResult.yKey}
              xLabel={trendResult.xLabel}
              yLabel={trendResult.yLabel}
              unit={trendResult.unit}
              darkMode={darkMode}
              height={260}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 min-h-[240px]">
              No date column detected in this dataset.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                {segmentResult ? segmentResult.plan.title : "Data Quality Summary"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {segmentResult ? "Top contributing segments" : "Score breakdown across four dimensions"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("visualizations")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Charts
            </button>
          </div>
          {segmentResult ? (
            <DynamicChart
              chartType="bar"
              rows={segmentResult.rows}
              xKey={segmentResult.xKey}
              yKey={segmentResult.yKey}
              xLabel={segmentResult.xLabel}
              yLabel={segmentResult.yLabel}
              unit={segmentResult.unit}
              darkMode={darkMode}
              height={260}
            />
          ) : null}
        </div>
      </div>

      {/* Pinned Saved Charts */}
      {pinnedCharts.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Saved Dashboard Charts
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pinnedCharts.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">{c.explanation}</p>
                <DynamicChart
                  chartType={c.chartType}
                  rows={c.rows}
                  xKey={c.xKey}
                  yKey={c.yKey}
                  xLabel={c.xLabel}
                  yLabel={c.yLabel}
                  unit={c.unit}
                  darkMode={darkMode}
                  height={220}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lower Split: Quality + Goals | Insights + Decisions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-5">
          {/* Data Quality Health */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Data Quality & Lineage
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("profiling")}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                View Profile
              </button>
            </div>
            <div className="flex items-baseline gap-3 mb-4">
              <span className="text-3xl font-display font-semibold text-slate-900 dark:text-white tabular-nums">
                {curScore}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                / 100 composite score {scoreDelta > 0 ? `(up from ${rawScore})` : ""}
              </span>
            </div>
            <div className="space-y-2.5 text-xs">
              {[
                { label: "Completeness (35%)", val: profile.quality.completenessScore },
                { label: "Uniqueness (25%)", val: profile.quality.uniquenessScore },
                { label: "Format Consistency (20%)", val: profile.quality.consistencyScore },
                { label: "Outlier Stability (20%)", val: profile.quality.outlierScore },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{row.label}</span>
                    <span className="font-mono tabular-nums font-medium">{row.val}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        row.val >= 85
                          ? "bg-emerald-600"
                          : row.val >= 65
                          ? "bg-amber-500"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${row.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {approvedOps} approved · {pendingOps} pending · {dataset.versions.length} version snapshots
            </p>
          </div>

          {/* Configurable Business Goals */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Custom Business Goals
              </h2>
              <button
                type="button"
                onClick={() => setShowGoalForm((s) => !s)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Goal
              </button>
            </div>
            {showGoalForm && (
              <form onSubmit={handleGoalSubmit} className="mb-4 space-y-2.5 pb-4 border-b border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  value={goalLabel}
                  onChange={(e) => setGoalLabel(e.target.value)}
                  placeholder="Goal title (e.g., Q2 Revenue Target)"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={goalCol}
                    onChange={(e) => setGoalCol(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {profile.numericColumns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={goalAgg}
                    onChange={(e) => setGoalAgg(e.target.value as "sum" | "avg" | "count" | "max")}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="sum">Sum</option>
                    <option value="avg">Average</option>
                    <option value="max">Maximum</option>
                    <option value="count">Count</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    placeholder="Target value"
                    className="col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <select
                    value={goalUnit}
                    onChange={(e) => setGoalUnit(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="$">USD ($)</option>
                    <option value="%">%</option>
                    <option value="">Units</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  Save Goal
                </button>
              </form>
            )}
            {goals.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No custom targets configured yet. Add a goal to track progress directly against your active dataset.
              </p>
            ) : (
              <div className="space-y-3">
                {goals.map((g) => {
                  const actual = evaluateGoal(g);
                  const pct = Math.min(100, Math.round((actual / g.targetValue) * 100));
                  return (
                    <div key={g.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{g.label}</span>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(g.id)}
                          className="text-slate-400 hover:text-rose-600 text-[11px] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{formatMetricValue(actual, g.unit)} actual</span>
                        <span>{pct}% of {formatMetricValue(g.targetValue, g.unit)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Insights & Recent Decisions */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Key Insights & Opportunities
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("insights")}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Open All
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {insights.slice(0, 4).map((ins) => (
                <div key={ins.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{ins.title}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{ins.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ins.confidence} confidence</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{ins.finding}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Recent Decisions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("decisions")}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Track Outcomes
              </button>
            </div>
            {decisions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No decisions logged yet. Accept a recommendation inside Insights to convert it into a tracked business decision.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {decisions.slice(0, 4).map((d) => (
                  <div key={d.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{d.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {d.owner || "Unassigned"} · Target: {d.targetValue || "—"}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      {d.status.replace("_", " ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
