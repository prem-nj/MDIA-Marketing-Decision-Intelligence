import React, { useMemo, useState } from "react";
import { BookmarkPlus, Download, Presentation, Trash2 } from "lucide-react";
import Papa from "papaparse";
import {
  ChartType,
  DatasetProfile,
  DatasetRecord,
  QueryPlan,
  SavedChart,
} from "../types/datapilot";
import { executeQueryPlan } from "../lib/queryEngine";
import { DynamicChart } from "./DynamicChart";

interface VisualizationsViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  savedCharts: SavedChart[];
  darkMode: boolean;
  onSaveChart: (chart: Omit<SavedChart, "id" | "createdAt">) => void;
  onToggleDeck: (chartId: string) => void;
  onTogglePin: (chartId: string) => void;
  onDeleteChart: (chartId: string) => void;
}

export const VisualizationsView: React.FC<VisualizationsViewProps> = ({
  dataset,
  profile,
  savedCharts,
  darkMode,
  onSaveChart,
  onToggleDeck,
  onTogglePin,
  onDeleteChart,
}) => {
  const [chartType, setChartType] = useState<ChartType>("bar");
  const [xCol, setXCol] = useState<string>(
    profile.categoricalColumns[0] || profile.dateColumns[0] || profile.columns[0]?.name || ""
  );
  const [yCol, setYCol] = useState<string>(
    profile.potentialTargetColumn || profile.numericColumns[0] || ""
  );
  const [yCol2, setYCol2] = useState<string>(profile.numericColumns[1] || profile.numericColumns[0] || "");
  const [agg, setAgg] = useState<QueryPlan["aggregation"]>("sum");
  const [dateGrain, setDateGrain] = useState<NonNullable<QueryPlan["dateGrain"]>>("month");
  const [limit, setLimit] = useState<number>(10);
  const [filterCol, setFilterCol] = useState<string>("");
  const [filterVal, setFilterVal] = useState<string>("");

  const currentRows = useMemo(() => {
    const v = dataset.versions.find((x) => x.version === dataset.currentVersion);
    return v ? v.rows : dataset.rawRows;
  }, [dataset]);

  const filterValues = useMemo(() => {
    if (!filterCol) return [];
    const set = new Set<string>();
    currentRows.forEach((r) => {
      const v = r[filterCol];
      if (v !== null && v !== undefined && String(v).trim() !== "") set.add(String(v).trim());
    });
    return Array.from(set).sort().slice(0, 30);
  }, [currentRows, filterCol]);

  const result = useMemo(() => {
    const plan: QueryPlan = {
      intent:
        chartType === "scatter"
          ? "correlation"
          : chartType === "histogram"
          ? "distribution"
          : profile.dateColumns.includes(xCol)
          ? "trend"
          : "comparison",
      title:
        chartType === "scatter"
          ? `${yCol} vs ${yCol2}`
          : chartType === "histogram"
          ? `Distribution of ${yCol}`
          : `${agg.toUpperCase()} ${yCol} by ${xCol}`,
      reasoning: "Custom visualization builder",
      groupBy: chartType === "scatter" || chartType === "histogram" || chartType === "kpi" ? undefined : xCol,
      dateGrain: profile.dateColumns.includes(xCol) ? dateGrain : "none",
      metric: yCol,
      secondaryMetric: chartType === "scatter" ? yCol2 : undefined,
      aggregation: agg,
      filters:
        filterCol && filterVal
          ? [{ column: filterCol, operator: "eq", value: filterVal }]
          : undefined,
      sortBy: profile.dateColumns.includes(xCol) ? "label" : "value",
      sortOrder: profile.dateColumns.includes(xCol) ? "asc" : "desc",
      limit: chartType === "scatter" || chartType === "histogram" ? 0 : limit,
      chartType,
      followUpSuggestions: [],
    };
    return executeQueryPlan(plan, currentRows, profile);
  }, [chartType, xCol, yCol, yCol2, agg, dateGrain, limit, filterCol, filterVal, currentRows, profile]);

  const datasetCharts = savedCharts.filter((c) => c.datasetId === dataset.id);

  const exportChartDataCsv = () => {
    const csv = Papa.unparse(result.rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.plan.title.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
          {dataset.name} · v{dataset.currentVersion}
        </p>
        <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
          Automatic Visualization Studio
        </h1>
      </div>

      {/* Controls + Live Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Chart Configuration
          </h2>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Chart Type</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(["bar", "line", "area", "pie", "donut", "scatter", "histogram", "kpi", "table"] as ChartType[]).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() => setChartType(ct)}
                  className={`py-1.5 text-xs font-medium rounded-lg border capitalize cursor-pointer transition-colors ${
                    chartType === ct
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {ct}
                </button>
              ))}
            </div>
          </div>

          {chartType !== "scatter" && chartType !== "histogram" && chartType !== "kpi" && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Group By (X-Axis)</label>
              <select
                value={xCol}
                onChange={(e) => setXCol(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {[...profile.categoricalColumns, ...profile.dateColumns, ...profile.booleanColumns].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {chartType === "scatter" ? "X Numeric Column" : "Metric (Y-Axis)"}
            </label>
            <select
              value={yCol}
              onChange={(e) => setYCol(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {profile.numericColumns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {chartType === "scatter" && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Y Numeric Column</label>
              <select
                value={yCol2}
                onChange={(e) => setYCol2(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {profile.numericColumns.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          {chartType !== "scatter" && chartType !== "histogram" && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Aggregation</label>
                <select
                  value={agg}
                  onChange={(e) => setAgg(e.target.value as QueryPlan["aggregation"])}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="sum">Sum</option>
                  <option value="avg">Average</option>
                  <option value="median">Median</option>
                  <option value="max">Max</option>
                  <option value="min">Min</option>
                  <option value="count">Count</option>
                </select>
              </div>
              {profile.dateColumns.includes(xCol) ? (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Date Grain</label>
                  <select
                    value={dateGrain}
                    onChange={(e) => setDateGrain(e.target.value as NonNullable<QueryPlan["dateGrain"]>)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="month">Month</option>
                    <option value="quarter">Quarter</option>
                    <option value="year">Year</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Top N</label>
                  <select
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value={5}>Top 5</option>
                    <option value={10}>Top 10</option>
                    <option value={20}>Top 20</option>
                    <option value={0}>All</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Optional Segment Filter */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Optional Filter</label>
            <select
              value={filterCol}
              onChange={(e) => {
                setFilterCol(e.target.value);
                setFilterVal("");
              }}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="">No filter</option>
              {profile.categoricalColumns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {filterCol && (
              <select
                value={filterVal}
                onChange={(e) => setFilterVal(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">All values</option>
                {filterValues.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Chart Display */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                {result.plan.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {result.headlineFormatted} · {result.executionSummary}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportChartDataCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveChart({
                    datasetId: dataset.id,
                    title: result.plan.title,
                    chartType,
                    xKey: result.xKey,
                    yKey: result.yKey,
                    xLabel: result.xLabel,
                    yLabel: result.yLabel,
                    unit: result.unit,
                    rows: result.rows,
                    explanation: result.executionSummary,
                    pinnedToDashboard: true,
                    includeInDeck: false,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save to Dashboard
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveChart({
                    datasetId: dataset.id,
                    title: result.plan.title,
                    chartType,
                    xKey: result.xKey,
                    yKey: result.yKey,
                    xLabel: result.xLabel,
                    yLabel: result.yLabel,
                    unit: result.unit,
                    rows: result.rows,
                    explanation: result.executionSummary,
                    pinnedToDashboard: false,
                    includeInDeck: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                <Presentation className="w-3.5 h-3.5" />
                Add to Deck
              </button>
            </div>
          </div>

          <DynamicChart
            chartType={chartType}
            rows={result.rows}
            xKey={result.xKey}
            yKey={result.yKey}
            xLabel={result.xLabel}
            yLabel={result.yLabel}
            unit={result.unit}
            headlineFormatted={result.headlineFormatted}
            title={result.plan.title}
            darkMode={darkMode}
            height={360}
          />
        </div>
      </div>

      {/* Saved Chart Library */}
      {datasetCharts.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Saved Chart Library ({datasetCharts.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {datasetCharts.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{c.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">{c.chartType}</p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onTogglePin(c.id)}
                      className={`cursor-pointer hover:underline ${c.pinnedToDashboard ? "text-blue-600 dark:text-blue-400 font-medium" : "text-slate-500"}`}
                    >
                      {c.pinnedToDashboard ? "Pinned" : "Pin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleDeck(c.id)}
                      className={`cursor-pointer hover:underline ${c.includeInDeck ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-slate-500"}`}
                    >
                      {c.includeInDeck ? "In Deck" : "Add Deck"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteChart(c.id)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete saved chart"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <DynamicChart
                  chartType={c.chartType}
                  rows={c.rows}
                  xKey={c.xKey}
                  yKey={c.yKey}
                  xLabel={c.xLabel}
                  yLabel={c.yLabel}
                  unit={c.unit}
                  darkMode={darkMode}
                  height={200}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
