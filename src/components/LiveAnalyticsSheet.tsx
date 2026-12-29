import React, { useMemo, useState } from "react";
import {
  BarChart3,
  BookmarkPlus,
  BookOpen,
  Filter,
  GitBranch,
  Plus,
  Presentation,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  ChartType,
  DataRow,
  DatasetProfile,
  DatasetRecord,
  InsightItem,
  QueryPlan,
  SavedChart,
} from "../types/datapilot";
import { CurrencyCode } from "../types/mdia";
import { SavedScenarioRecord } from "../lib/intelligenceEngine";
import { computeAdaptiveKPIs, extractStatisticalFacts } from "../lib/insightsEngine";
import { executeQueryPlan } from "../lib/queryEngine";
import { profileDataset } from "../lib/dataEngine";
import { DynamicChart } from "./DynamicChart";
import { RootCausePanel } from "./intelligence/RootCausePanel";
import { ScenarioSimulatorPanel } from "./intelligence/ScenarioSimulatorPanel";
import { DataStorytellingPanel } from "./intelligence/DataStorytellingPanel";

type AnalyticsSubView = "sheet" | "root_cause" | "simulator" | "storytelling";

interface LiveAnalyticsSheetProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  rows: DataRow[];
  insights: InsightItem[];
  savedCharts: SavedChart[];
  darkMode: boolean;
  currency?: CurrencyCode;
  savedScenarios?: SavedScenarioRecord[];
  onSaveScenario?: (scenario: Omit<SavedScenarioRecord, "id" | "createdAt">) => void;
  onDeleteScenario?: (id: string) => void;
  onSaveChart: (chart: Omit<SavedChart, "id" | "createdAt">) => void;
  onReplaceInsights: (items: InsightItem[]) => void;
  onCreateDecision: (insight: InsightItem) => void;
}

export const LiveAnalyticsSheet: React.FC<LiveAnalyticsSheetProps> = ({
  dataset,
  profile,
  rows,
  insights,
  savedCharts,
  darkMode,
  currency = "INR",
  savedScenarios = [],
  onSaveScenario = () => {},
  onDeleteScenario = () => {},
  onSaveChart,
  onReplaceInsights,
  onCreateDecision,
}) => {
  const [subView, setSubView] = useState<AnalyticsSubView>("sheet");
  // Qlik-style associative cross-filters: { [columnName]: selectedValue }
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [showBuilder, setShowBuilder] = useState(false);
  const [customChartType, setCustomChartType] = useState<ChartType>("bar");
  const [customX, setCustomX] = useState(profile.categoricalColumns[0] || profile.dateColumns[0] || "");
  const [customY, setCustomY] = useState(profile.potentialTargetColumn || profile.numericColumns[0] || "");
  const [customAgg, setCustomAgg] = useState<QueryPlan["aggregation"]>("sum");
  const [refreshingInsights, setRefreshingInsights] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    const entries = Object.entries(selections);
    if (entries.length === 0) return rows;
    return rows.filter((r) =>
      entries.every(([col, val]) => String(r[col] ?? "(Missing)").trim() === val)
    );
  }, [rows, selections]);

  const filteredProfile = useMemo(
    () => (Object.keys(selections).length === 0 ? profile : profileDataset(filteredRows)),
    [selections, profile, filteredRows]
  );

  const kpis = useMemo(
    () => computeAdaptiveKPIs(filteredRows, filteredProfile),
    [filteredRows, filteredProfile]
  );

  const dateCol = profile.dateColumns[0];
  const metricCol = profile.potentialTargetColumn || profile.numericColumns[0];
  const cat1 = profile.categoricalColumns[0];
  const cat2 = profile.categoricalColumns[1];
  const metric2 = profile.numericColumns.find((c) => c !== metricCol);

  const trendRes = useMemo(() => {
    if (!dateCol || !metricCol) return null;
    return executeQueryPlan(
      {
        intent: "trend",
        title: `Monthly ${metricCol.replace(/_/g, " ")}`,
        reasoning: "Period trend",
        groupBy: dateCol,
        dateGrain: "month",
        metric: metricCol,
        aggregation: "sum",
        chartType: "area",
        sortBy: "label",
        sortOrder: "asc",
        followUpSuggestions: [],
      },
      filteredRows,
      filteredProfile
    );
  }, [dateCol, metricCol, filteredRows, filteredProfile]);

  const cat1Res = useMemo(() => {
    if (!cat1 || !metricCol) return null;
    return executeQueryPlan(
      {
        intent: "ranking",
        title: `${metricCol.replace(/_/g, " ")} by ${cat1.replace(/_/g, " ")}`,
        reasoning: "Primary segment comparison",
        groupBy: cat1,
        metric: metricCol,
        aggregation: "sum",
        chartType: "bar",
        sortBy: "value",
        sortOrder: "desc",
        limit: 8,
        followUpSuggestions: [],
      },
      filteredRows,
      filteredProfile
    );
  }, [cat1, metricCol, filteredRows, filteredProfile]);

  const cat2Res = useMemo(() => {
    if (!cat2 || !metricCol) return null;
    return executeQueryPlan(
      {
        intent: "comparison",
        title: `${metricCol.replace(/_/g, " ")} Share by ${cat2.replace(/_/g, " ")}`,
        reasoning: "Secondary mix",
        groupBy: cat2,
        metric: metricCol,
        aggregation: "sum",
        chartType: "donut",
        sortBy: "value",
        sortOrder: "desc",
        limit: 6,
        followUpSuggestions: [],
      },
      filteredRows,
      filteredProfile
    );
  }, [cat2, metricCol, filteredRows, filteredProfile]);

  const scatterRes = useMemo(() => {
    if (!metricCol || !metric2) return null;
    return executeQueryPlan(
      {
        intent: "correlation",
        title: `${metricCol.replace(/_/g, " ")} vs ${metric2.replace(/_/g, " ")}`,
        reasoning: "Variable association",
        metric: metricCol,
        secondaryMetric: metric2,
        aggregation: "sum",
        chartType: "scatter",
        followUpSuggestions: [],
      },
      filteredRows,
      filteredProfile
    );
  }, [metricCol, metric2, filteredRows, filteredProfile]);

  const filterOptions = useMemo(() => {
    return profile.categoricalColumns.slice(0, 3).map((col) => {
      const vals = Array.from(
        new Set(rows.map((r) => String(r[col] ?? "(Missing)").trim()))
      )
        .sort()
        .slice(0, 12);
      return { col, vals };
    });
  }, [profile.categoricalColumns, rows]);

  const customRes = useMemo(() => {
    if (!showBuilder || !customY) return null;
    return executeQueryPlan(
      {
        intent: customChartType === "histogram" ? "distribution" : "comparison",
        title: `${customAgg.toUpperCase()} ${customY}${customX ? ` by ${customX}` : ""}`,
        reasoning: "Custom sheet chart",
        groupBy: customChartType === "histogram" || customChartType === "kpi" ? undefined : customX,
        dateGrain: profile.dateColumns.includes(customX) ? "month" : "none",
        metric: customY,
        aggregation: customAgg,
        chartType: customChartType,
        sortBy: profile.dateColumns.includes(customX) ? "label" : "value",
        sortOrder: profile.dateColumns.includes(customX) ? "asc" : "desc",
        limit: 10,
        followUpSuggestions: [],
      },
      filteredRows,
      filteredProfile
    );
  }, [showBuilder, customChartType, customX, customY, customAgg, filteredRows, filteredProfile, profile.dateColumns]);

  const toggleSelection = (col: string, val: string) => {
    setSelections((prev) => {
      if (prev[col] === val) {
        const next = { ...prev };
        delete next[col];
        return next;
      }
      return { ...prev, [col]: val };
    });
  };

  const handleRefreshInsights = async () => {
    setRefreshingInsights(true);
    try {
      const facts = extractStatisticalFacts(filteredRows, filteredProfile, dataset.rawProfile);
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetName: dataset.name,
          rowCount: filteredRows.length,
          qualityScore: filteredProfile.quality.overallScore,
          computedFacts: facts,
          kpis: kpis.map((k) => ({ label: k.label, value: k.value, note: k.delta || k.subtext })),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const now = new Date().toISOString();
        onReplaceInsights(
          (data.insights || []).map((i: Record<string, string>, idx: number) => ({
            id: `ins_ai_${Date.now()}_${idx}`,
            datasetId: dataset.id,
            title: i.title || "Finding",
            category: (i.category as InsightItem["category"]) || "opportunity",
            finding: i.finding || "",
            supportingEvidence: i.supportingEvidence || "",
            businessImpact: i.businessImpact || "",
            confidence: (i.confidence as InsightItem["confidence"]) || "Medium",
            recommendedAction: i.recommendedAction || "",
            limitation: i.limitation || "",
            status: "new",
            includeInDeck: true,
            createdAt: now,
            source: "ai",
          }))
        );
        setToast("Refreshed AI insights from current selections");
        setTimeout(() => setToast(null), 2500);
      }
    } finally {
      setRefreshingInsights(false);
    }
  };

  const activeFilterCount = Object.keys(selections).length;
  const datasetCharts = savedCharts.filter((c) => c.datasetId === dataset.id);

  const subTabs: Array<{
    id: AnalyticsSubView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "sheet", label: "BI Sheet", icon: BarChart3 },
    { id: "root_cause", label: "Root Cause Analysis", icon: GitBranch },
    { id: "simulator", label: "What-if Simulator", icon: SlidersHorizontal },
    { id: "storytelling", label: "AI Storytelling", icon: BookOpen },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Intelligence Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {subTabs.map((t) => {
            const Icon = t.icon;
            const active = subView === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubView(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400 px-2 whitespace-nowrap">
          {rows.length.toLocaleString()} rows · {profile.columnCount} cols
        </span>
      </div>

      {subView === "root_cause" && (
        <RootCausePanel
          rows={filteredRows}
          profile={filteredProfile}
          currency={currency}
          darkMode={darkMode}
        />
      )}

      {subView === "simulator" && (
        <ScenarioSimulatorPanel
          datasetId={dataset.id}
          rows={filteredRows}
          profile={filteredProfile}
          currency={currency}
          darkMode={darkMode}
          savedScenarios={savedScenarios}
          onSaveScenario={onSaveScenario}
          onDeleteScenario={onDeleteScenario}
        />
      )}

      {subView === "storytelling" && (
        <DataStorytellingPanel
          datasetId={dataset.id}
          datasetName={dataset.name}
          rows={filteredRows}
          profile={filteredProfile}
          currency={currency}
          onTrackDecision={onCreateDecision}
        />
      )}

      {subView === "sheet" && (
        <>
          {/* Qlik-style Selections / Cross-Filter Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 pr-2 border-r border-slate-200 dark:border-slate-800">
              <Filter className="w-3.5 h-3.5" />
              <span>Filters</span>
            </div>

        {filterOptions.map(({ col, vals }) => (
          <select
            key={col}
            value={selections[col] || ""}
            onChange={(e) => {
              const v = e.target.value;
              setSelections((prev) => {
                if (!v) {
                  const n = { ...prev };
                  delete n[col];
                  return n;
                }
                return { ...prev, [col]: v };
              });
            }}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            <option value="">All {col.replace(/_/g, " ")}</option>
            {vals.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        ))}

        {Object.entries(selections).map(([col, val]) => (
          <button
            key={col}
            type="button"
            onClick={() => toggleSelection(col, val)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 cursor-pointer"
          >
            {col}: {val}
            <X className="w-3 h-3" />
          </button>
        ))}

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={() => setSelections({})}
            className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
          >
            Clear all
          </button>
        )}

        <div className="ml-auto flex items-center gap-3">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredRows.length.toLocaleString()} / {rows.length.toLocaleString()} rows
          </span>
          <button
            type="button"
            onClick={() => setShowBuilder((s) => !s)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {showBuilder ? "Close Builder" : "Custom Chart"}
          </button>
        </div>
      </div>

      {toast && (
        <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium px-1">{toast}</p>
      )}

      {/* Optional Expandable Custom Chart Builder */}
      {showBuilder && customRes && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={customChartType}
              onChange={(e) => setCustomChartType(e.target.value as ChartType)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {["bar", "line", "area", "donut", "pie", "scatter", "histogram", "kpi", "table"].map((t) => (
                <option key={t} value={t}>{t.toUpperCase()}</option>
              ))}
            </select>
            <select
              value={customX}
              onChange={(e) => setCustomX(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {[...profile.categoricalColumns, ...profile.dateColumns].map((c) => (
                <option key={c} value={c}>X: {c}</option>
              ))}
            </select>
            <select
              value={customY}
              onChange={(e) => setCustomY(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {profile.numericColumns.map((c) => (
                <option key={c} value={c}>Y: {c}</option>
              ))}
            </select>
            <select
              value={customAgg}
              onChange={(e) => setCustomAgg(e.target.value as QueryPlan["aggregation"])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="sum">Sum</option>
              <option value="avg">Average</option>
              <option value="median">Median</option>
              <option value="count">Count</option>
            </select>
            <button
              type="button"
              onClick={() => {
                onSaveChart({
                  datasetId: dataset.id,
                  title: customRes.plan.title,
                  chartType: customChartType,
                  xKey: customRes.xKey,
                  yKey: customRes.yKey,
                  xLabel: customRes.xLabel,
                  yLabel: customRes.yLabel,
                  unit: customRes.unit,
                  rows: customRes.rows,
                  explanation: customRes.executionSummary,
                  pinnedToDashboard: true,
                  includeInDeck: true,
                });
                setToast("Saved chart to Sheet & Presentation Deck");
                setTimeout(() => setToast(null), 2500);
              }}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save to Sheet & Deck
            </button>
          </div>
          <DynamicChart
            chartType={customChartType}
            rows={customRes.rows}
            xKey={customRes.xKey}
            yKey={customRes.yKey}
            xLabel={customRes.xLabel}
            yLabel={customRes.yLabel}
            unit={customRes.unit}
            darkMode={darkMode}
            height={250}
          />
        </div>
      )}

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((k) => (
          <div key={k.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{k.label}</p>
            <p className="mt-1.5 text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {k.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {k.delta ? (
                <span className={k.deltaPositive === false ? "text-rose-600 dark:text-rose-400 font-medium mr-1" : "text-emerald-600 dark:text-emerald-400 font-medium mr-1"}>
                  {k.delta}
                </span>
              ) : null}
              {k.subtext}
            </p>
          </div>
        ))}
      </div>

      {/* 2x2 Qlik Sense BI Sheet Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {trendRes && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                {trendRes.plan.title}
              </h3>
              <button
                type="button"
                onClick={() => {
                  onSaveChart({
                    datasetId: dataset.id,
                    title: trendRes.plan.title,
                    chartType: "area",
                    xKey: trendRes.xKey,
                    yKey: trendRes.yKey,
                    xLabel: trendRes.xLabel,
                    yLabel: trendRes.yLabel,
                    unit: trendRes.unit,
                    rows: trendRes.rows,
                    explanation: trendRes.executionSummary,
                    pinnedToDashboard: false,
                    includeInDeck: true,
                  });
                  setToast("Added trend chart to Deck");
                  setTimeout(() => setToast(null), 2000);
                }}
                className="text-[11px] text-slate-400 hover:text-blue-600 cursor-pointer inline-flex items-center gap-1"
              >
                <Presentation className="w-3 h-3" /> Deck
              </button>
            </div>
            <DynamicChart
              chartType="area"
              rows={trendRes.rows}
              xKey={trendRes.xKey}
              yKey={trendRes.yKey}
              xLabel={trendRes.xLabel}
              yLabel={trendRes.yLabel}
              unit={trendRes.unit}
              darkMode={darkMode}
              height={230}
            />
          </div>
        )}

        {cat1Res && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  {cat1Res.plan.title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use filters above to slice all charts together
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {cat1Res.headlineFormatted}
              </span>
            </div>
            <DynamicChart
              chartType="bar"
              rows={cat1Res.rows}
              xKey={cat1Res.xKey}
              yKey={cat1Res.yKey}
              xLabel={cat1Res.xLabel}
              yLabel={cat1Res.yLabel}
              unit={cat1Res.unit}
              darkMode={darkMode}
              height={230}
            />
          </div>
        )}

        {cat2Res && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white mb-2">
              {cat2Res.plan.title}
            </h3>
            <DynamicChart
              chartType="donut"
              rows={cat2Res.rows}
              xKey={cat2Res.xKey}
              yKey={cat2Res.yKey}
              xLabel={cat2Res.xLabel}
              yLabel={cat2Res.yLabel}
              unit={cat2Res.unit}
              darkMode={darkMode}
              height={230}
            />
          </div>
        )}

        {scatterRes && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                {scatterRes.plan.title}
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {scatterRes.headlineFormatted} (p={scatterRes.stats?.pValue})
              </span>
            </div>
            <DynamicChart
              chartType="scatter"
              rows={scatterRes.rows}
              xKey={scatterRes.xKey}
              yKey={scatterRes.yKey}
              xLabel={scatterRes.xLabel}
              yLabel={scatterRes.yLabel}
              unit={scatterRes.unit}
              darkMode={darkMode}
              height={230}
            />
          </div>
        )}
      </div>

      {/* Saved Custom Charts */}
      {datasetCharts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {datasetCharts.slice(0, 4).map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-sm font-semibold text-slate-900 dark:text-white mb-2">{c.title}</p>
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
      )}

      {/* Integrated Verified Insights Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Verified Insights & Recommended Actions
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Grounded in real statistical tests (correlation never presented as causation)
            </p>
          </div>
          <button
            type="button"
            disabled={refreshingInsights}
            onClick={() => void handleRefreshInsights()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingInsights ? "animate-spin" : ""}`} />
            {refreshingInsights ? "Refreshing..." : "Refresh AI Insights"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {insights.slice(0, 6).map((ins) => (
            <div
              key={ins.id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                  {ins.category} · {ins.confidence} confidence
                </p>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{ins.title}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {ins.finding}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCreateDecision(ins)}
                className="self-start text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Track as Decision →
              </button>
            </div>
          ))}
        </div>
          </div>
        </>
      )}
    </div>
  );
};
