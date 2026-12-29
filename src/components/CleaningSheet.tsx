import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileWarning,
  Fingerprint,
  History,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import Papa from "papaparse";
import {
  CleaningMethod,
  CleaningProposal,
  DataRow,
  DatasetProfile,
  DatasetRecord,
} from "../types/datapilot";
import { isMissing, tryParseNumber } from "../lib/dataEngine";

type AnomalyFilter =
  | "all"
  | "missing_values"
  | "duplicates"
  | "duplicate_ids"
  | "outliers"
  | "type_correction"
  | "inconsistency"
  | "feature_engineering"
  | "standardization";

interface CleaningSheetProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  rows: DataRow[];
  onApprove: (proposalId: string, modifiedMethod?: CleaningMethod) => void;
  onReject: (proposalId: string) => void;
  onApproveSafeBatch: () => void;
  onRestoreVersion: (datasetId: string, version: number) => void;
  onUploadClick: () => void;
  onLoadSample: (type: "retail" | "marketing") => void;
  onDeleteDataset: (datasetId: string) => void;
  onGoToAnalytics: () => void;
}

export const CleaningSheet: React.FC<CleaningSheetProps> = ({
  dataset,
  profile,
  rows,
  onApprove,
  onReject,
  onApproveSafeBatch,
  onRestoreVersion,
  onUploadClick,
  onLoadSample,
  onDeleteDataset,
  onGoToAnalytics,
}) => {
  const [anomalyFilter, setAnomalyFilter] = useState<AnomalyFilter>("all");
  const [rightTab, setRightTab] = useState<"rows" | "columns" | "audit">("rows");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [modifyId, setModifyId] = useState<string | null>(null);
  const [methodDrafts, setMethodDrafts] = useState<Record<string, CleaningMethod>>({});
  const [showResolved, setShowResolved] = useState(false);

  const rawProfile = dataset.rawProfile;
  const score = profile.quality.overallScore;
  const scoreDelta = score - rawProfile.quality.overallScore;

  // Format drift cell count (currency strings + percent strings + multi-format dates)
  const formatDriftCount = useMemo(() => {
    return profile.columns.reduce((sum, c) => {
      if (c.type === "currency") return sum + (c.currencyCount || 0);
      if (c.type === "percentage") return sum + (c.percentCount || 0);
      if (c.type === "date" && c.dateFormatVariants && c.dateFormatVariants.length > 1) {
        return sum + Math.round(c.nonNullCount * 0.15);
      }
      return sum;
    }, 0);
  }, [profile]);

  const textDriftCount = useMemo(() => {
    return profile.columns.reduce(
      (sum, c) =>
        sum +
        (c.whitespaceIssueCount || 0) +
        (c.casingIssueCount || 0) +
        (c.spellingVariants?.reduce((s, v) => s + v.count, 0) || 0),
      0
    );
  }, [profile]);

  // 6 signature visual Anomaly Icon Cards
  const anomalyCards: Array<{
    id: AnomalyFilter;
    label: string;
    count: number;
    rawCount: number;
    icon: React.ComponentType<{ className?: string }>;
    tone: "rose" | "amber" | "indigo" | "blue";
    hint: string;
  }> = [
    {
      id: "missing_values",
      label: "Null / Missing",
      count: profile.missingCellCount,
      rawCount: rawProfile.missingCellCount,
      icon: FileWarning,
      tone: "amber",
      hint: `${profile.missingPct.toFixed(1)}% of cells`,
    },
    {
      id: "duplicates",
      label: "Duplicate Rows",
      count: profile.exactDuplicateCount,
      rawCount: rawProfile.exactDuplicateCount,
      icon: Copy,
      tone: "rose",
      hint: `${profile.duplicatePct.toFixed(1)}% exact copies`,
    },
    {
      id: "duplicate_ids",
      label: "Duplicate IDs",
      count: profile.duplicateIdCount,
      rawCount: rawProfile.duplicateIdCount,
      icon: Fingerprint,
      tone: "rose",
      hint: profile.duplicateIdColumn ? `In ${profile.duplicateIdColumn}` : "No ID conflict",
    },
    {
      id: "outliers",
      label: "Outliers (IQR)",
      count: profile.outlierCellCount,
      rawCount: rawProfile.outlierCellCount,
      icon: AlertTriangle,
      tone: "indigo",
      hint: "Extreme values",
    },
    {
      id: "type_correction",
      label: "Format / Types",
      count: formatDriftCount,
      rawCount: dataset.proposals
        .filter((p) => p.category === "type_correction")
        .reduce((s, p) => s + p.affectedCount, 0),
      icon: SlidersHorizontal,
      tone: "blue",
      hint: "$, %, dates, bools",
    },
    {
      id: "inconsistency",
      label: "Spelling & Case",
      count: textDriftCount,
      rawCount: dataset.proposals
        .filter((p) => p.category === "inconsistency")
        .reduce((s, p) => s + p.affectedCount, 0),
      icon: Type,
      tone: "amber",
      hint: "Spaces & typos",
    },
  ];

  const toneClasses: Record<string, { iconBg: string; iconColor: string; activeBorder: string }> = {
    rose: {
      iconBg: "bg-rose-50 dark:bg-rose-950/40",
      iconColor: "text-rose-600 dark:text-rose-400",
      activeBorder: "border-rose-500 ring-1 ring-rose-500/30",
    },
    amber: {
      iconBg: "bg-amber-50 dark:bg-amber-950/40",
      iconColor: "text-amber-600 dark:text-amber-400",
      activeBorder: "border-amber-500 ring-1 ring-amber-500/30",
    },
    indigo: {
      iconBg: "bg-indigo-50 dark:bg-indigo-950/40",
      iconColor: "text-indigo-600 dark:text-indigo-400",
      activeBorder: "border-indigo-500 ring-1 ring-indigo-500/30",
    },
    blue: {
      iconBg: "bg-blue-50 dark:bg-blue-950/40",
      iconColor: "text-blue-600 dark:text-blue-400",
      activeBorder: "border-blue-500 ring-1 ring-blue-500/30",
    },
  };

  const pendingOps = dataset.proposals.filter((p) => p.status === "pending");
  const safeBatchOps = pendingOps.filter((p) => p.safeForBatch);
  const resolvedOps = dataset.proposals.filter((p) => p.status !== "pending");

  const filteredProposals = useMemo(() => {
    const base = showResolved ? dataset.proposals : pendingOps;
    if (anomalyFilter === "all") return base;
    if (anomalyFilter === "duplicate_ids") {
      return base.filter((p) => p.recommendedMethod === "remove_duplicate_ids");
    }
    if (anomalyFilter === "duplicates") {
      return base.filter((p) => p.category === "duplicates");
    }
    return base.filter((p) => p.category === anomalyFilter);
  }, [dataset.proposals, pendingOps, showResolved, anomalyFilter]);

  // Compute highlighted rows for the live table inspector based on selected anomaly card
  const duplicateRowSet = useMemo(
    () => new Set(profile.exactDuplicateRowIndices),
    [profile.exactDuplicateRowIndices]
  );
  const outlierBounds = useMemo(() => {
    const map: Record<string, { lo: number; hi: number }> = {};
    profile.columns.forEach((c) => {
      if (c.role === "metric" && typeof c.iqrLower === "number" && typeof c.iqrUpper === "number") {
        map[c.name] = { lo: c.iqrLower, hi: c.iqrUpper };
      }
    });
    return map;
  }, [profile]);

  const inspectorColumns = useMemo(() => {
    if (rows.length === 0) return [];
    return Object.keys(rows[0]).slice(0, 7);
  }, [rows]);

  const inspectorRows = useMemo(() => {
    const indexed = rows.map((row, idx) => ({ row, idx }));
    if (anomalyFilter === "missing_values") {
      return indexed.filter(({ row }) => inspectorColumns.some((c) => isMissing(row[c])) || Object.values(row).some((v) => isMissing(v))).slice(0, 25);
    }
    if (anomalyFilter === "duplicates") {
      return indexed.filter(({ idx }) => duplicateRowSet.has(idx)).slice(0, 25);
    }
    if (anomalyFilter === "duplicate_ids" && profile.duplicateIdColumn) {
      const idCol = profile.duplicateIdColumn;
      const dupIds = new Set(profile.duplicateIdValues);
      return indexed.filter(({ row }) => dupIds.has(String(row[idCol] ?? "").trim())).slice(0, 25);
    }
    if (anomalyFilter === "outliers") {
      return indexed
        .filter(({ row }) =>
          Object.entries(outlierBounds).some(([col, b]) => {
            const n = tryParseNumber(row[col]);
            return n !== null && (n < b.lo || n > b.hi);
          })
        )
        .slice(0, 25);
    }
    return indexed.slice(0, 25);
  }, [rows, anomalyFilter, inspectorColumns, duplicateRowSet, outlierBounds, profile]);

  const handleExportCleanCsv = () => {
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${dataset.name.replace(/\s+/g, "_")}_v${dataset.currentVersion}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categoryIcon = (cat: CleaningProposal["category"]) => {
    switch (cat) {
      case "missing_values":
        return FileWarning;
      case "duplicates":
        return Copy;
      case "outliers":
        return AlertTriangle;
      case "type_correction":
        return SlidersHorizontal;
      case "inconsistency":
        return Type;
      default:
        return Sparkles;
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Qlik-style Dataset Summary & Quick Actions Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Active Dataset</p>
            <p className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              {dataset.name}
            </p>
          </div>
          <div className="h-7 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
          <div className="flex items-center gap-5 text-xs">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Rows</p>
              <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {profile.rowCount.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Columns</p>
              <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {profile.columnCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Quality Score</p>
              <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                <span className={score >= 85 ? "text-emerald-600 dark:text-emerald-400" : score >= 65 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400"}>
                  {score}
                </span>
                <span className="text-slate-400">/100</span>
                {scoreDelta > 0 && (
                  <span className="ml-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    +{scoreDelta}
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Version</p>
              <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                v{dataset.currentVersion}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload CSV / XLSX / JSON
          </button>
          <button
            type="button"
            onClick={() => onLoadSample(dataset.name.includes("Marketing") ? "retail" : "marketing")}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Try {dataset.name.includes("Marketing") ? "Sales" : "Marketing"} Sample
          </button>
          <button
            type="button"
            onClick={handleExportCleanCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Clean CSV
          </button>
          <button
            type="button"
            onClick={() => onDeleteDataset(dataset.id)}
            title="Remove this dataset"
            aria-label="Remove dataset"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove
          </button>
        </div>
      </div>

      {/* 6 Visual Anomaly Icon Cards (Click any card to filter queue & highlight rows) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {anomalyCards.map((card) => {
          const Icon = card.icon;
          const isClean = card.count === 0;
          const isActive = anomalyFilter === card.id;
          const tone = toneClasses[card.tone];
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setAnomalyFilter(isActive ? "all" : card.id)}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer bg-white dark:bg-slate-900 ${
                isActive
                  ? tone.activeBorder
                  : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isClean
                      ? "bg-emerald-50 dark:bg-emerald-950/40"
                      : tone.iconBg
                  }`}
                >
                  {isClean ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Icon className={`w-4 h-4 ${tone.iconColor}`} />
                  )}
                </div>
                <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {card.count}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                {card.label}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {isClean ? "Clean — resolved" : card.hint}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Split Qlik-style Workspace: Human-in-the-Loop Queue Left | Highlighted Row Inspector Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Human-in-the-Loop Approval Queue */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Human-in-the-Loop Cleaning Queue
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {pendingOps.length} pending · {resolvedOps.length} done
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {anomalyFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setAnomalyFilter("all")}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Show all issues
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowResolved((s) => !s)}
                className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {showResolved ? "Pending Only" : "Show History"}
              </button>
              {dataset.currentVersion > 0 && (
                <button
                  type="button"
                  onClick={() => onRestoreVersion(dataset.id, Math.max(0, dataset.currentVersion - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Undo
                </button>
              )}
              {safeBatchOps.length > 0 && (
                <button
                  type="button"
                  onClick={onApproveSafeBatch}
                  className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3 h-3" />
                  Approve Safe ({safeBatchOps.length})
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
            {filteredProposals.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {anomalyFilter === "all"
                    ? "All cleaning proposals have been reviewed!"
                    : "No pending proposals in this anomaly category."}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your dataset lineage is verified and ready for interactive BI exploration.
                </p>
                <button
                  type="button"
                  onClick={onGoToAnalytics}
                  className="mt-1 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  Open Live Analytics Sheet
                </button>
              </div>
            ) : (
              filteredProposals.map((prop) => {
                const Icon = categoryIcon(prop.category);
                const selectedMethod = methodDrafts[prop.id] || prop.selectedMethod;
                const methodMeta = prop.availableMethods.find((m) => m.value === selectedMethod);
                const isPreview = previewId === prop.id;
                const isModify = modifyId === prop.id;

                return (
                  <div key={prop.id} className="p-4 space-y-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/20 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono">{prop.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">{prop.column}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{prop.affectedCount} rows</span>
                            {prop.destructive && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-rose-600 dark:text-rose-400 font-medium">Destructive</span>
                              </>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                            {prop.issueTitle} — <span className="font-normal text-blue-700 dark:text-blue-400">{methodMeta?.label || selectedMethod}</span>
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {prop.reason}
                          </p>
                        </div>
                      </div>

                      {prop.status === "pending" ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewId(isPreview ? null : prop.id)}
                            title="Preview before & after values"
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {prop.availableMethods.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setModifyId(isModify ? null : prop.id)}
                              title="Modify cleaning method"
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onReject(prop.id)}
                            title="Reject change"
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onApprove(prop.id, methodDrafts[prop.id])}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            Approve
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            prop.status === "approved"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-400"
                          }`}
                        >
                          {prop.status === "approved" ? `Applied (v${prop.versionApplied})` : "Rejected"}
                        </span>
                      )}
                    </div>

                    {isModify && prop.status === "pending" && (
                      <div className="pl-11 grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {prop.availableMethods.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setMethodDrafts((prev) => ({ ...prev, [prop.id]: m.value }))}
                            className={`text-left px-2.5 py-1.5 rounded-md border text-[11px] cursor-pointer ${
                              selectedMethod === m.value
                                ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200"
                                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            <span className="font-semibold">{m.label}</span>
                            <span className="block text-[10px] opacity-80">{m.description}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {isPreview && (
                      <div className="ml-11 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                            <tr>
                              <th className="px-2.5 py-1.5 font-medium">Row</th>
                              <th className="px-2.5 py-1.5 font-medium">Before</th>
                              <th className="px-2.5 py-1.5 font-medium">After</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {prop.sampleChanges.map((sc, i) => (
                              <tr key={i}>
                                <td className="px-2.5 py-1 font-mono text-slate-400">{sc.rowIndex}</td>
                                <td className="px-2.5 py-1 font-mono text-rose-600 dark:text-rose-400 break-all">{sc.before}</td>
                                <td className="px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-400 break-all">{sc.after}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Highlighted Live Data Inspector / Column Health / Audit Log */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              {[
                { id: "rows", label: "Flagged Rows" },
                { id: "columns", label: "Column Health" },
                { id: "audit", label: `Audit (${dataset.auditLog.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id as "rows" | "columns" | "audit")}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    rightTab === t.id
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {anomalyFilter === "all" ? "All highlights" : `Filtered: ${anomalyFilter.replace("_", " ")}`}
            </span>
          </div>

          {rightTab === "rows" && (
            <div className="overflow-auto max-h-[580px]">
              <div className="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-3">
                <span className="text-amber-700 dark:text-amber-400">■ Null cell</span>
                <span className="text-rose-600 dark:text-rose-400">■ Duplicate row</span>
                <span className="text-indigo-600 dark:text-indigo-400">■ Outlier (IQR)</span>
              </div>
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-800/60 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-2.5 py-2 text-slate-400 font-medium">#</th>
                    {inspectorColumns.map((c) => (
                      <th key={c} className="px-2.5 py-2 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {inspectorRows.length === 0 ? (
                    <tr>
                      <td colSpan={inspectorColumns.length + 1} className="p-8 text-center text-slate-500">
                        No flagged rows remain for this anomaly type.
                      </td>
                    </tr>
                  ) : (
                    inspectorRows.map(({ row, idx }) => {
                      const isDup = duplicateRowSet.has(idx);
                      return (
                        <tr
                          key={idx}
                          className={
                            isDup
                              ? "bg-rose-50/70 dark:bg-rose-950/25"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/30"
                          }
                        >
                          <td className="px-2.5 py-1.5 font-mono text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          {inspectorColumns.map((c) => {
                            const val = row[c];
                            const nullCell = isMissing(val);
                            const num = tryParseNumber(val);
                            const b = outlierBounds[c];
                            const isOutlier = b && num !== null && (num < b.lo || num > b.hi);
                            return (
                              <td
                                key={c}
                                className={`px-2.5 py-1.5 whitespace-nowrap max-w-[140px] truncate ${
                                  nullCell
                                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 italic"
                                    : isOutlier
                                    ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-mono font-semibold"
                                    : typeof val === "number"
                                    ? "font-mono tabular-nums text-right text-slate-800 dark:text-slate-100"
                                    : "text-slate-700 dark:text-slate-300"
                                }`}
                              >
                                {nullCell ? "null" : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {rightTab === "columns" && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[580px] overflow-y-auto">
              {profile.columns.map((c) => {
                const completeness = Math.round(100 - c.missingPct);
                return (
                  <div key={c.name} className="px-4 py-2.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-white truncate">{c.name}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {c.type} · {c.uniqueCount} unique
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            completeness >= 95 ? "bg-emerald-600" : completeness >= 80 ? "bg-amber-500" : "bg-rose-500"
                          }`}
                          style={{ width: `${completeness}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-14 text-right">
                        {completeness}% full
                      </span>
                    </div>
                  </div>
                );
              })}
              <div className="p-4 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Quality score weights: Completeness 35% ({profile.quality.completenessScore}), Uniqueness 25% ({profile.quality.uniquenessScore}), Format Consistency 20% ({profile.quality.consistencyScore}), Outlier Stability 20% ({profile.quality.outlierScore}).
              </div>
            </div>
          )}

          {rightTab === "audit" && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[580px] overflow-y-auto">
              {dataset.auditLog.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  <History className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                  Approve or reject any operation to record an auditable snapshot entry.
                </div>
              ) : (
                [...dataset.auditLog].reverse().map((a) => (
                  <div key={a.id} className="px-4 py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-slate-500">
                        {a.operationId} · v{a.datasetVersion}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRestoreVersion(dataset.id, a.recoverableVersion)}
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Restore v{a.recoverableVersion}
                      </button>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200">{a.summary}</p>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {a.approvalType.replace("_", " ")} · {a.affectedRows} rows
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
