import React, { useMemo, useState } from "react";
import { ArrowRight, BookOpen, RefreshCw } from "lucide-react";
import { DataRow, DatasetProfile, InsightItem } from "../../types/datapilot";
import { CurrencyCode } from "../../types/mdia";
import {
  buildLocalDataStories,
  DataStoryItem,
  extractStorytellingFacts,
  runRootCauseAnalysis,
} from "../../lib/intelligenceEngine";

interface DataStorytellingPanelProps {
  datasetId: string;
  datasetName: string;
  rows: DataRow[];
  profile: DatasetProfile;
  currency: CurrencyCode;
  onTrackDecision: (insight: InsightItem) => void;
}

export const DataStorytellingPanel: React.FC<DataStorytellingPanelProps> = ({
  datasetId,
  datasetName,
  rows,
  profile,
  currency,
  onTrackDecision,
}) => {
  const [metricCol, setMetricCol] = useState(
    profile.potentialTargetColumn || profile.numericColumns[0] || ""
  );
  const [segmentCol, setSegmentCol] = useState(profile.categoricalColumns[0] || "");
  const [aiStories, setAiStories] = useState<DataStoryItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const rca = useMemo(
    () =>
      runRootCauseAnalysis(
        rows,
        profile,
        metricCol,
        segmentCol,
        profile.dateColumns[0] || undefined,
        "sum"
      ),
    [rows, profile, metricCol, segmentCol]
  );

  const calculatedStories = useMemo(
    () => buildLocalDataStories(rca, profile, currency),
    [rca, profile, currency]
  );

  const stories = aiStories || calculatedStories;

  const handleGenerateAiStories = async () => {
    if (!rca) return;
    setLoading(true);
    setStatusMsg(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const facts = extractStorytellingFacts(rca, profile, currency);
      const res = await fetch("/api/ai/storytelling", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          datasetName,
          metricColumn: metricCol,
          segmentColumn: segmentCol || "Overall",
          qualityScore: profile.quality.overallScore,
          missingPct: profile.missingPct,
          rowCount: rows.length,
          periodLabel: rca.periodLabel,
          computedFacts: facts,
        }),
      });
      if (!res.ok) {
        throw new Error("AI narrative service unavailable — showing calculated data stories.");
      }
      const data = await res.json();
      const items: DataStoryItem[] = (data.stories || []).map(
        (s: Record<string, string>, idx: number) => ({
          id: `story_ai_${Date.now()}_${idx}`,
          title: s.title || "Analytical Story",
          confidence: (s.confidence as DataStoryItem["confidence"]) || "Medium",
          whatHappened: s.whatHappened || "",
          whatChanged: s.whatChanged || "",
          contributingSegments: s.contributingSegments || "",
          whyItMatters: s.whyItMatters || "",
          investigateNext: s.investigateNext || "",
          recommendedAction: s.recommendedAction || "",
          limitation: s.limitation || "",
          evidenceSummary: s.evidenceSummary || "",
          source: "ai",
        })
      );
      if (items.length > 0) {
        setAiStories(items);
        setStatusMsg("Generated AI stories strictly grounded in calculated results.");
      } else {
        setStatusMsg("Showing deterministic calculated data stories.");
      }
    } catch {
      setStatusMsg("Could not reach AI service — showing verified calculated stories.");
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  if (profile.numericColumns.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
        Upload a dataset with numeric KPI columns to generate 6-part AI Data Stories.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label className="text-slate-500 dark:text-slate-400">Focus KPI</label>
            <select
              value={metricCol}
              onChange={(e) => {
                setMetricCol(e.target.value);
                setAiStories(null);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {profile.numericColumns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-500 dark:text-slate-400">Segment</label>
            <select
              value={segmentCol}
              onChange={(e) => {
                setSegmentCol(e.target.value);
                setAiStories(null);
              }}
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
        </div>

        <button
          type="button"
          disabled={loading || !rca}
          onClick={() => void handleGenerateAiStories()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Generating Stories..." : "Generate AI Stories"}
        </button>
      </div>

      {statusMsg && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 px-1">{statusMsg}</p>
      )}

      {stories.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <BookOpen className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-xs text-slate-500">Need at least 4 rows to generate grounded stories.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {stories.map((story) => (
            <article
              key={story.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {story.source === "ai" ? "AI Narrative" : "Calculated Brief"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{story.confidence} confidence</span>
                    {story.evidenceSummary && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[11px]">{story.evidenceSummary}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                    {story.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onTrackDecision({
                      id: story.id,
                      datasetId,
                      title: story.title,
                      category: "opportunity",
                      finding: `${story.whatHappened} ${story.whatChanged}`,
                      supportingEvidence: story.evidenceSummary,
                      businessImpact: story.whyItMatters,
                      confidence: story.confidence,
                      recommendedAction: story.recommendedAction,
                      limitation: story.limitation,
                      status: "accepted",
                      includeInDeck: true,
                      createdAt: new Date().toISOString(),
                      source: story.source === "ai" ? "ai" : "statistical",
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Track as Decision
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Exact 6-Part Storytelling Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">What happened?</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{story.whatHappened}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">What changed?</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{story.whatChanged}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Which segments contributed?</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{story.contributingSegments}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Why should you care?</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{story.whyItMatters}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">What should be investigated next?</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{story.investigateNext}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">What action is recommended?</p>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{story.recommendedAction}</p>
                </div>
              </div>

              <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 dark:text-slate-500">
                Limitation: {story.limitation}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
