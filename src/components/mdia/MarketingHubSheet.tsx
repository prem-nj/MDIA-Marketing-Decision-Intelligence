import React, { useState } from "react";
import {
  CheckCircle2,
  Database,
  FileBarChart2,
  FlaskConical,
  LayoutDashboard,
  Lightbulb,
  ShoppingBag,
  Trash2,
  Upload,
} from "lucide-react";
import { DatasetRecord, SavedChart } from "../../types/datapilot";
import {
  MarketingDecision,
  MarketingExperiment,
  MarketingOpportunity,
  MarketingSourceType,
  MarketingSummary,
  MdiaSettings,
  SOURCE_META,
  UploadedSourceMeta,
} from "../../types/mdia";
import { TodayDashboard } from "./TodayDashboard";
import { OpportunitiesView } from "./OpportunitiesView";
import { ExperimentsView } from "./ExperimentsView";
import { WeeklyReportsView } from "./WeeklyReportsView";

export type MarketingSubTab = "today" | "opportunities" | "experiments" | "reports" | "sources";

interface MarketingHubSheetProps {
  initialSubTab?: MarketingSubTab;
  datasets: DatasetRecord[];
  sourceMetas: Record<string, UploadedSourceMeta>;
  summary: MarketingSummary;
  settings: MdiaSettings;
  opportunities: MarketingOpportunity[];
  experiments: MarketingExperiment[];
  decisions: MarketingDecision[];
  savedCharts: SavedChart[];
  darkMode: boolean;
  onUploadFile: (file: File, forcedSource?: MarketingSourceType) => void;
  onUploadClick: () => void;
  onChangeSourceType: (datasetId: string, nextSource: MarketingSourceType) => void;
  onDeleteDataset: (datasetId: string) => void;
  onInspectDataset: (datasetId: string) => void;
  onLoadDemo: () => void;
  onCreateExperimentFromOpp: (opp: MarketingOpportunity) => void;
  onCreateDecisionFromOpp: (opp: MarketingOpportunity) => void;
  onDismissOpp: (oppId: string) => void;
  onAddExperiment: (exp: Omit<MarketingExperiment, "id" | "createdAt" | "updatedAt">) => void;
  onUpdateExperiment: (id: string, patch: Partial<MarketingExperiment>) => void;
  onDeleteExperiment: (id: string) => void;
  onPromoteExperimentToDecision: (exp: MarketingExperiment) => void;
  onGoToAnalyst: () => void;
}

const ALL_SOURCES: MarketingSourceType[] = ["google_ads", "meta_ads", "ga4", "orders"];

export const MarketingHubSheet: React.FC<MarketingHubSheetProps> = ({
  initialSubTab = "today",
  datasets,
  sourceMetas,
  summary,
  settings,
  opportunities,
  experiments,
  decisions,
  savedCharts,
  darkMode,
  onUploadFile,
  onUploadClick,
  onChangeSourceType,
  onDeleteDataset,
  onInspectDataset,
  onLoadDemo,
  onCreateExperimentFromOpp,
  onCreateDecisionFromOpp,
  onDismissOpp,
  onAddExperiment,
  onUpdateExperiment,
  onDeleteExperiment,
  onPromoteExperimentToDecision,
  onGoToAnalyst,
}) => {
  const [subTab, setSubTab] = useState<MarketingSubTab>(initialSubTab);
  const openOpsCount = opportunities.filter((o) => o.status === "open").length;

  const tabs: Array<{
    id: MarketingSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "today", label: "Today", icon: LayoutDashboard },
    { id: "opportunities", label: "Opportunities", icon: Lightbulb },
    { id: "experiments", label: "Experiments", icon: FlaskConical },
    { id: "reports", label: "Weekly Report", icon: FileBarChart2 },
    { id: "sources", label: "Ad & Store Sources", icon: Database },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Sub-navigation inside the DataPilot workspace frame */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.id === "opportunities" && openOpsCount > 0 && (
                  <span className={`font-mono text-[10px] tabular-nums ${active ? "text-blue-100" : "text-amber-700 dark:text-amber-400"}`}>
                    ({openOpsCount})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-slate-500 dark:text-slate-400 px-2 tabular-nums whitespace-nowrap">
          {datasets.length} {datasets.length === 1 ? "source file" : "source files"} linked
        </span>
      </div>

      {subTab === "today" && (
        <TodayDashboard
          summary={summary}
          settings={settings}
          opportunities={opportunities}
          darkMode={darkMode}
          hasAnyDataset={datasets.length > 0}
          onGoToData={() => setSubTab("sources")}
          onGoToOpportunities={() => setSubTab("opportunities")}
          onOpenAnalyst={onGoToAnalyst}
          onUploadClick={onUploadClick}
          onLoadDemo={onLoadDemo}
        />
      )}

      {subTab === "opportunities" && (
        <OpportunitiesView
          opportunities={opportunities}
          settings={settings}
          hasData={summary.hasData}
          onCreateExperiment={(opp) => {
            onCreateExperimentFromOpp(opp);
            setSubTab("experiments");
          }}
          onCreateDecision={onCreateDecisionFromOpp}
          onDismiss={onDismissOpp}
          onGoToData={() => setSubTab("sources")}
        />
      )}

      {subTab === "experiments" && (
        <ExperimentsView
          experiments={experiments}
          settings={settings}
          darkMode={darkMode}
          onAddExperiment={onAddExperiment}
          onUpdateExperiment={onUpdateExperiment}
          onDeleteExperiment={onDeleteExperiment}
          onPromoteToDecision={onPromoteExperimentToDecision}
        />
      )}

      {subTab === "reports" && (
        <WeeklyReportsView
          summary={summary}
          settings={settings}
          opportunities={opportunities}
          experiments={experiments}
          decisions={decisions}
          primaryDataset={datasets[0] || null}
          savedCharts={savedCharts}
          onGoToData={() => setSubTab("sources")}
        />
      )}

      {subTab === "sources" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                Marketing Source Matching
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Uploaded CSV/Excel files are automatically matched to Google Ads, Meta Ads, GA4, or Store Orders using column headers.
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadDemo}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Load 4-source demo data
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ALL_SOURCES.map((sourceType) => {
              const info = SOURCE_META[sourceType];
              const matched = datasets.filter((d) => sourceMetas[d.id]?.sourceType === sourceType);
              const connected = matched.length > 0;
              const Icon = sourceType === "orders" ? ShoppingBag : Database;

              return (
                <div
                  key={sourceType}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                      <div>
                        <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                          {info.label}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {connected ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3 h-3" />
                              Connected ({matched.length})
                            </span>
                          ) : (
                            "Waiting for CSV upload"
                          )}
                        </p>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                      <Upload className="w-3 h-3" />
                      Upload
                      <input
                        type="file"
                        accept=".csv,.tsv,.xlsx,.xls,.json"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onUploadFile(f, sourceType);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {info.description}
                  </p>

                  {matched.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                      {matched.map((ds) => {
                        const meta = sourceMetas[ds.id];
                        return (
                          <div key={ds.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 dark:text-white truncate">
                                {ds.fileName}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {meta?.detectionConfidence || "High"} match · {meta?.detectionReason || ""}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <select
                                value={meta?.sourceType || sourceType}
                                onChange={(e) =>
                                  onChangeSourceType(ds.id, e.target.value as MarketingSourceType)
                                }
                                aria-label="Change source type"
                                className="px-1.5 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                              >
                                {ALL_SOURCES.map((s) => (
                                  <option key={s} value={s}>
                                    {SOURCE_META[s].shortLabel}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => onInspectDataset(ds.id)}
                                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                              >
                                Clean
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteDataset(ds.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                aria-label={`Remove ${ds.fileName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
