import React, { useMemo, useState } from "react";
import { Check, Plus, RefreshCw, X } from "lucide-react";
import {
  DatasetProfile,
  DatasetRecord,
  InsightItem,
} from "../types/datapilot";
import { computeAdaptiveKPIs, extractStatisticalFacts } from "../lib/insightsEngine";

interface InsightsViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  insights: InsightItem[];
  onReplaceInsights: (items: InsightItem[], summary?: string) => void;
  onUpdateInsight: (id: string, patch: Partial<InsightItem>) => void;
  onCreateDecisionFromInsight: (insight: InsightItem) => void;
  executiveSummary?: string;
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  dataset,
  profile,
  insights,
  onReplaceInsights,
  onUpdateInsight,
  onCreateDecisionFromInsight,
  executiveSummary,
}) => {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");

  const currentRows = useMemo(() => {
    const v = dataset.versions.find((x) => x.version === dataset.currentVersion);
    return v ? v.rows : dataset.rawRows;
  }, [dataset]);

  const handleGenerateAiInsights = async () => {
    setGenerating(true);
    setError(null);
    try {
      const facts = extractStatisticalFacts(currentRows, profile, dataset.rawProfile);
      const kpis = computeAdaptiveKPIs(currentRows, profile).map((k) => ({
        label: k.label,
        value: k.value,
        note: k.delta || k.subtext,
      }));
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetName: dataset.name,
          rowCount: currentRows.length,
          qualityScore: profile.quality.overallScore,
          computedFacts: facts,
          kpis,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Server could not generate AI insights.");
      }
      const data = await res.json();
      const now = new Date().toISOString();
      const newItems: InsightItem[] = (data.insights || []).map((i: Record<string, string>, idx: number) => ({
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
      }));
      onReplaceInsights(newItems, data.executiveSummary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to refresh AI insights.");
    } finally {
      setGenerating(false);
    }
  };

  const categories = ["all", "trend", "opportunity", "risk", "correlation", "anomaly", "segment"];
  const visible = insights.filter((i) => (catFilter === "all" ? true : i.category === catFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {dataset.name} · Evidence-grounded findings (correlation never stated as causation)
          </p>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Insights & Opportunities
          </h1>
        </div>
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerateAiInsights()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`} />
          {generating ? "Synthesizing Insights..." : "Refresh AI Insights"}
        </button>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          {error} — Showing verified deterministic statistical insights below.
        </div>
      )}

      {executiveSummary && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1">Executive Synthesis</p>
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{executiveSummary}</p>
        </div>
      )}

      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
              catFilter === cat
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {visible.map((ins) => (
          <div
            key={ins.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span className="capitalize">{ins.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ins.confidence} confidence</span>
                  <span aria-hidden="true">·</span>
                  <span>{ins.source === "ai" ? "AI synthesis" : "Statistical engine"}</span>
                  {ins.status !== "new" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                        {ins.status}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                  {ins.title}
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ins.includeInDeck}
                  onChange={(e) => onUpdateInsight(ins.id, { includeInDeck: e.target.checked })}
                  className="rounded border-slate-300"
                />
                Include in Deck
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Finding</p>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{ins.finding}</p>
              </div>
              <div>
                <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Supporting Evidence</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{ins.supportingEvidence}</p>
              </div>
              <div>
                <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Business Impact</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{ins.businessImpact}</p>
              </div>
              <div>
                <p className="font-medium text-slate-500 dark:text-slate-400 mb-1">Recommended Action</p>
                {editingId === ins.id ? (
                  <div className="space-y-2">
                    <textarea
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      rows={2}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateInsight(ins.id, { recommendedAction: editDraft, status: "modified" });
                          setEditingId(null);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{ins.recommendedAction}</p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
              Limitations: {ins.limitation}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onUpdateInsight(ins.id, { status: "accepted" })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Accept
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingId(ins.id);
                  setEditDraft(ins.recommendedAction);
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Modify
              </button>
              <button
                type="button"
                onClick={() => onUpdateInsight(ins.id, { status: "rejected", includeInDeck: false })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Reject
              </button>
              <button
                type="button"
                onClick={() => onCreateDecisionFromInsight(ins)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer ml-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Decision
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
