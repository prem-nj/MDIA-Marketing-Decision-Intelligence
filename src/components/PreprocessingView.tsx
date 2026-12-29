import React, { useState } from "react";
import { Check, Eye, History, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import {
  CleaningMethod,
  CleaningProposal,
  DatasetProfile,
  DatasetRecord,
} from "../types/datapilot";

interface PreprocessingViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  onApprove: (proposalId: string, modifiedMethod?: CleaningMethod) => void;
  onReject: (proposalId: string) => void;
  onApproveSafeBatch: () => void;
  onRestoreVersion: (datasetId: string, version: number) => void;
}

const CATEGORY_LABELS: Record<CleaningProposal["category"], string> = {
  missing_values: "Missing Values",
  duplicates: "Duplicates",
  outliers: "Outliers",
  type_correction: "Type Corrections",
  inconsistency: "Inconsistencies",
  standardization: "Standardization",
  feature_engineering: "Feature Engineering",
};

export const PreprocessingView: React.FC<PreprocessingViewProps> = ({
  dataset,
  profile,
  onApprove,
  onReject,
  onApproveSafeBatch,
  onRestoreVersion,
}) => {
  const [activeTab, setActiveTab] = useState<"review" | "audit" | "compare">("review");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [modifyId, setModifyId] = useState<string | null>(null);
  const [methodDrafts, setMethodDrafts] = useState<Record<string, CleaningMethod>>({});

  const pendingCount = dataset.proposals.filter((p) => p.status === "pending").length;
  const approvedCount = dataset.proposals.filter((p) => p.status === "approved").length;
  const rejectedCount = dataset.proposals.filter((p) => p.status === "rejected").length;
  const safeBatchCount = dataset.proposals.filter((p) => p.status === "pending" && p.safeForBatch).length;

  const filtered = dataset.proposals.filter((p) =>
    statusFilter === "all" ? true : p.status === statusFilter
  );

  const rawQ = dataset.rawProfile.quality;
  const curQ = profile.quality;
  const canUndo = dataset.currentVersion > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {dataset.name} · v{dataset.currentVersion} · {approvedCount} approved · {pendingCount} pending · {rejectedCount} rejected
          </p>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Human-in-the-Loop Cleaning Studio
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canUndo && (
            <button
              type="button"
              onClick={() => onRestoreVersion(dataset.id, Math.max(0, dataset.currentVersion - 1))}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo Last
            </button>
          )}
          {safeBatchCount > 0 && (
            <button
              type="button"
              onClick={onApproveSafeBatch}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              Approve Safe Batch ({safeBatchCount})
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {[
            { id: "review", label: `Review Proposals (${pendingCount})` },
            { id: "compare", label: "Before & After" },
            { id: "audit", label: `Audit Log (${dataset.auditLog.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as "review" | "audit" | "compare")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === "review" && (
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(["all", "pending", "approved", "rejected"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md capitalize cursor-pointer ${
                  statusFilter === st
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Review Center */}
      {activeTab === "review" && (
        <div className="space-y-4">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No cleaning operations match the selected filter.
            </div>
          ) : (
            filtered.map((prop) => {
              const selectedMethod = methodDrafts[prop.id] || prop.selectedMethod;
              const isPreviewOpen = previewId === prop.id;
              const isModifyOpen = modifyId === prop.id;
              const methodMeta = prop.availableMethods.find((m) => m.value === selectedMethod);

              return (
                <div
                  key={prop.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-1.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-slate-600 dark:text-slate-300">{prop.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[prop.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>Column: <strong className="text-slate-800 dark:text-slate-200">{prop.column}</strong></span>
                        <span aria-hidden="true">·</span>
                        <span>{prop.confidence} confidence</span>
                        {prop.destructive && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-600 dark:text-rose-400 font-medium">Destructive</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                        {prop.issueTitle}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {prop.issueDescription}
                      </p>
                    </div>

                    <div className="text-left lg:text-right shrink-0">
                      <p className="text-lg font-display font-semibold text-slate-900 dark:text-white tabular-nums">
                        {prop.affectedCount.toLocaleString()} records
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {prop.affectedPct.toFixed(1)}% of dataset
                      </p>
                    </div>
                  </div>

                  {/* Explanation Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Proposed Action</p>
                      <p className="text-slate-900 dark:text-slate-100 font-medium">
                        {methodMeta?.label || selectedMethod}
                      </p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Why Recommended</p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{prop.reason}</p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Expected Impact</p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{prop.expectedImpact}</p>
                    </div>
                  </div>

                  {/* Modify Selector */}
                  {isModifyOpen && prop.status === "pending" && (
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        Choose an alternative cleaning method:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {prop.availableMethods.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setMethodDrafts((prev) => ({ ...prev, [prop.id]: m.value }))}
                            className={`text-left p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                              selectedMethod === m.value
                                ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200"
                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            <p className="font-semibold">{m.label}</p>
                            <p className="text-[11px] opacity-80 mt-0.5">{m.description}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Preview Table */}
                  {isPreviewOpen && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-medium">Row</th>
                            <th className="px-3 py-2 font-medium">Original Value</th>
                            <th className="px-3 py-2 font-medium">Proposed Value</th>
                            <th className="px-3 py-2 font-medium">Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {prop.sampleChanges.map((sc, i) => (
                            <tr key={i}>
                              <td className="px-3 py-1.5 font-mono tabular-nums text-slate-500">{sc.rowIndex}</td>
                              <td className="px-3 py-1.5 font-mono text-rose-600 dark:text-rose-400 break-all">{sc.before}</td>
                              <td className="px-3 py-1.5 font-mono text-emerald-700 dark:text-emerald-400 break-all">{sc.after}</td>
                              <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400">{sc.note || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Actions Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {prop.status === "pending" ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onApprove(prop.id, methodDrafts[prop.id])}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onReject(prop.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        {prop.availableMethods.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setModifyId(isModifyOpen ? null : prop.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            Modify
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewId(isPreviewOpen ? null : prop.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {isPreviewOpen ? "Hide Preview" : "Preview"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 text-xs">
                        <span
                          className={
                            prop.status === "approved"
                              ? "font-semibold text-emerald-700 dark:text-emerald-400"
                              : "font-semibold text-slate-500 dark:text-slate-400"
                          }
                        >
                          {prop.status === "approved"
                            ? `Approved & applied in v${prop.versionApplied}`
                            : "Rejected by reviewer"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewId(isPreviewOpen ? null : prop.id)}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {isPreviewOpen ? "Hide changes" : "View sample changes"}
                        </button>
                      </div>
                    )}
                    {prop.safeForBatch && prop.status === "pending" && (
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        Eligible for safe batch approval
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Before & After Comparison */}
      {activeTab === "compare" && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Raw Upload (v0) vs. Current Approved Dataset (v{dataset.currentVersion})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Quality Metric</th>
                  <th className="px-4 py-3 font-medium text-right">Raw (v0)</th>
                  <th className="px-4 py-3 font-medium text-right">Current (v{dataset.currentVersion})</th>
                  <th className="px-5 py-3 font-medium text-right">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  { label: "Overall Quality Score", before: rawQ.overallScore, after: curQ.overallScore, unit: "/100", higherBetter: true },
                  { label: "Completeness Score", before: rawQ.completenessScore, after: curQ.completenessScore, unit: "%", higherBetter: true },
                  { label: "Uniqueness Score", before: rawQ.uniquenessScore, after: curQ.uniquenessScore, unit: "%", higherBetter: true },
                  { label: "Format Consistency Score", before: rawQ.consistencyScore, after: curQ.consistencyScore, unit: "%", higherBetter: true },
                  { label: "Outlier Stability Score", before: rawQ.outlierScore, after: curQ.outlierScore, unit: "%", higherBetter: true },
                  { label: "Missing Cells", before: dataset.rawProfile.missingCellCount, after: profile.missingCellCount, unit: "", higherBetter: false },
                  { label: "Exact Duplicate Rows", before: dataset.rawProfile.exactDuplicateCount, after: profile.exactDuplicateCount, unit: "", higherBetter: false },
                  { label: "Total Columns", before: dataset.rawProfile.columnCount, after: profile.columnCount, unit: "", higherBetter: true },
                  { label: "Total Records", before: dataset.rawProfile.rowCount, after: profile.rowCount, unit: "", higherBetter: true },
                ].map((r) => {
                  const diff = r.after - r.before;
                  const good = r.higherBetter ? diff > 0 : diff < 0;
                  return (
                    <tr key={r.label}>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{r.label}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {r.before.toLocaleString()}{r.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {r.after.toLocaleString()}{r.unit}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono tabular-nums font-medium ${
                          diff === 0
                            ? "text-slate-400"
                            : good
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Log */}
      {activeTab === "audit" && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Immutable Operation Audit Log
            </h2>
          </div>
          {dataset.auditLog.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No operations have been approved or rejected yet. Every human approval records an auditable entry here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">ID</th>
                    <th className="px-3 py-2.5 font-medium">Version</th>
                    <th className="px-3 py-2.5 font-medium">Column</th>
                    <th className="px-3 py-2.5 font-medium">Summary</th>
                    <th className="px-3 py-2.5 font-medium text-right">Rows</th>
                    <th className="px-3 py-2.5 font-medium">Approval</th>
                    <th className="px-4 py-2.5 font-medium text-right">Recovery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...dataset.auditLog].reverse().map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{entry.operationId}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        v{entry.datasetVersion}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">{entry.column}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 max-w-md">{entry.summary}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {entry.affectedRows}
                      </td>
                      <td className="px-3 py-2.5 capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {entry.approvalType.replace("_", " ")}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRestoreVersion(dataset.id, entry.recoverableVersion)}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Restore v{entry.recoverableVersion}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
