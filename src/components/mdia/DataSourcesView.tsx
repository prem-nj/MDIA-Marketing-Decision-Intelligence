import React, { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Upload,
} from "lucide-react";
import { CleaningMethod, DataRow, DatasetProfile, DatasetRecord } from "../../types/datapilot";
import {
  MarketingSourceType,
  SOURCE_META,
  UploadedSourceMeta,
} from "../../types/mdia";
import { CleaningSheet } from "../CleaningSheet";

interface DataSourcesViewProps {
  datasets: DatasetRecord[];
  sourceMetas: Record<string, UploadedSourceMeta>;
  onUploadFile: (file: File, forcedSource?: MarketingSourceType) => void;
  onUploadClick: () => void;
  onChangeSourceType: (datasetId: string, nextSource: MarketingSourceType) => void;
  onDeleteDataset: (datasetId: string) => void;
  onLoadDemo: () => void;
  // CleaningSheet passthrough for inspecting & cleaning any uploaded source file
  onApproveProposal: (datasetId: string, proposalId: string, modifiedMethod?: CleaningMethod) => void;
  onRejectProposal: (datasetId: string, proposalId: string) => void;
  onApproveSafeBatch: (datasetId: string) => void;
  onRestoreVersion: (datasetId: string, version: number) => void;
  getDatasetRows: (ds: DatasetRecord) => DataRow[];
  getDatasetProfile: (rows: DataRow[]) => DatasetProfile;
  onGoToToday: () => void;
}

const ALL_SOURCES: MarketingSourceType[] = ["google_ads", "meta_ads", "ga4", "orders"];

const SOURCE_ICON: Record<MarketingSourceType, React.ComponentType<{ className?: string }>> = {
  google_ads: Database,
  meta_ads: Database,
  ga4: ShieldCheck,
  orders: ShoppingBag,
};

export const DataSourcesView: React.FC<DataSourcesViewProps> = ({
  datasets,
  sourceMetas,
  onUploadFile,
  onUploadClick,
  onChangeSourceType,
  onDeleteDataset,
  onLoadDemo,
  onApproveProposal,
  onRejectProposal,
  onApproveSafeBatch,
  onRestoreVersion,
  getDatasetRows,
  getDatasetProfile,
  onGoToToday,
}) => {
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const inspectingDs = datasets.find((d) => d.id === inspectingId) || null;

  if (inspectingDs) {
    const rows = getDatasetRows(inspectingDs);
    const profile = getDatasetProfile(rows);
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setInspectingId(null)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Data Sources
        </button>
        <CleaningSheet
          dataset={inspectingDs}
          profile={profile}
          rows={rows}
          onApprove={(proposalId, method) => onApproveProposal(inspectingDs.id, proposalId, method)}
          onReject={(proposalId) => onRejectProposal(inspectingDs.id, proposalId)}
          onApproveSafeBatch={() => onApproveSafeBatch(inspectingDs.id)}
          onRestoreVersion={onRestoreVersion}
          onUploadClick={onUploadClick}
          onLoadSample={() => onLoadDemo()}
          onDeleteDataset={(id) => {
            onDeleteDataset(id);
            setInspectingId(null);
          }}
          onGoToAnalytics={onGoToToday}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Data Sources
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload CSV or Excel exports from Google Ads, Meta Ads, GA4, and Store Orders — columns are automatically matched to each source
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLoadDemo}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Load Demo Data
          </button>
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload CSV / Excel
          </button>
        </div>
      </div>

      {/* Auto-matching Dropzone */}
      <div
        onClick={onUploadClick}
        className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-7 text-center hover:border-blue-500 transition-colors cursor-pointer"
      >
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
        <p className="text-sm font-display font-semibold text-slate-900 dark:text-white">
          Drop any marketing CSV, XLSX, or JSON file here
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          MDIA reads column headers automatically to map Google Ads, Meta Ads, Web Analytics (GA4), or Store Orders
        </p>
      </div>

      {/* 4 Dedicated MDIA Source Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {ALL_SOURCES.map((sourceType) => {
          const info = SOURCE_META[sourceType];
          const Icon = SOURCE_ICON[sourceType];
          const matchingDatasets = datasets.filter(
            (ds) => sourceMetas[ds.id]?.sourceType === sourceType
          );
          const connected = matchingDatasets.length > 0;

          return (
            <div
              key={sourceType}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                        {info.label}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {connected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            Connected ({matchingDatasets.length} {matchingDatasets.length === 1 ? "file" : "files"})
                          </span>
                        ) : (
                          "Not uploaded yet"
                        )}
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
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

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {info.description}
                </p>

                {!connected && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                    Expected columns: {info.sampleColumns.slice(0, 5).join(", ")}
                  </p>
                )}
              </div>

              {matchingDatasets.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {matchingDatasets.map((ds) => {
                    const meta = sourceMetas[ds.id];
                    const rows = getDatasetRows(ds);
                    const pendingAnomalies = ds.proposals.filter((p) => p.status === "pending").length;
                    return (
                      <div key={ds.id} className="py-2.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-white truncate">
                            {ds.fileName}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setInspectingId(ds.id)}
                              className="px-2 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              Inspect & Clean{pendingAnomalies > 0 ? ` (${pendingAnomalies})` : ""}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDataset(ds.id)}
                              title="Remove file"
                              aria-label={`Remove ${ds.fileName}`}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">
                            {rows.length.toLocaleString()} rows · Auto-match: {meta?.detectionConfidence || "High"}
                          </span>
                          <select
                            value={meta?.sourceType || sourceType}
                            onChange={(e) =>
                              onChangeSourceType(ds.id, e.target.value as MarketingSourceType)
                            }
                            aria-label="Change source mapping"
                            className="px-1.5 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            {ALL_SOURCES.map((s) => (
                              <option key={s} value={s}>
                                {SOURCE_META[s].shortLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                        {meta?.detectionReason && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                            {meta.detectionReason}
                          </p>
                        )}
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
  );
};
