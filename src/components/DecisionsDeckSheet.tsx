import React, { useMemo, useState } from "react";
import { Download, Plus, Presentation, Trash2 } from "lucide-react";
import {
  DataRow,
  DatasetProfile,
  DatasetRecord,
  DecisionRecord,
  ExportHistoryItem,
  InsightItem,
  SavedChart,
} from "../types/datapilot";
import {
  DeckOptions,
  DeckTheme,
  generateExecutivePdf,
  generateExecutivePptx,
} from "../lib/pptxGenerator";
import { computeAdaptiveKPIs } from "../lib/insightsEngine";

interface DecisionsDeckSheetProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  rows: DataRow[];
  charts: SavedChart[];
  insights: InsightItem[];
  decisions: DecisionRecord[];
  exportsHistory: ExportHistoryItem[];
  onAddDecision: (d: Omit<DecisionRecord, "id" | "createdAt" | "updatedAt">) => void;
  onUpdateDecision: (id: string, patch: Partial<DecisionRecord>) => void;
  onDeleteDecision: (id: string) => void;
  onRecordExport: (item: Omit<ExportHistoryItem, "id" | "createdAt">) => void;
}

export const DecisionsDeckSheet: React.FC<DecisionsDeckSheetProps> = ({
  dataset,
  profile,
  rows,
  charts,
  insights,
  decisions,
  exportsHistory,
  onAddDecision,
  onUpdateDecision,
  onDeleteDecision,
  onRecordExport,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [decTitle, setDecTitle] = useState("");
  const [decOwner, setDecOwner] = useState("");
  const [decTarget, setDecTarget] = useState("");

  const [deckTitle, setDeckTitle] = useState(`${dataset.name} — Executive Briefing`);
  const [theme, setTheme] = useState<DeckTheme>("executive_light");
  const [audience, setAudience] = useState<DeckOptions["audience"]>("Founder");
  const [slideCount, setSlideCount] = useState(10);
  const [useAiNarrative, setUseAiNarrative] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const kpis = useMemo(() => computeAdaptiveKPIs(rows, profile), [rows, profile]);
  const datasetCharts = charts.filter((c) => c.datasetId === dataset.id);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!decTitle.trim()) return;
    onAddDecision({
      datasetId: dataset.id,
      title: decTitle.trim(),
      description: "",
      owner: decOwner.trim() || "Unassigned",
      targetMetric: profile.potentialTargetColumn || "KPI",
      baselineValue: "Current baseline",
      targetValue: decTarget.trim() || "TBD",
      actualOutcome: "Pending",
      status: "proposed",
      impactRating: "Pending",
      dueDate: "",
    });
    setDecTitle("");
    setDecOwner("");
    setDecTarget("");
    setShowAdd(false);
  };

  const handleExportPptx = async () => {
    setGenerating(true);
    setStatusMsg(null);
    try {
      let narrative: DeckOptions["narrative"] | undefined;
      if (useAiNarrative) {
        const approved = dataset.proposals.filter((p) => p.status === "approved").length;
        const res = await fetch("/api/ai/presentation-narrative", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: deckTitle,
            datasetName: dataset.name,
            audience,
            detailLevel: "standard",
            kpis: kpis.map((k) => ({ label: k.label, value: k.value })),
            cleaningSummary: `Quality moved from ${dataset.rawProfile.quality.overallScore}/100 to ${profile.quality.overallScore}/100 (${approved} operations approved).`,
            insights: insights.slice(0, 6).map((i) => ({
              title: i.title,
              finding: i.finding,
              recommendedAction: i.recommendedAction,
            })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          narrative = data.narrative;
        }
      }
      const fileName = await generateExecutivePptx(dataset, charts, insights, decisions, {
        title: deckTitle,
        theme,
        audience,
        detailLevel: "standard",
        slideCount,
        selectedChartIds: datasetCharts.map((c) => c.id),
        selectedInsightIds: insights.filter((i) => i.includeInDeck).map((i) => i.id),
        narrative,
      });
      onRecordExport({
        datasetId: dataset.id,
        datasetName: dataset.name,
        title: deckTitle,
        format: "pptx",
        audience,
        slideCount,
      });
      setStatusMsg(`Downloaded editable presentation: ${fileName}`);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Could not generate presentation.");
    } finally {
      setGenerating(false);
    }
  };

  const handleExportPdf = () => {
    const fileName = generateExecutivePdf(dataset, insights, decisions, {
      title: deckTitle,
      theme,
      audience,
      detailLevel: "standard",
      slideCount,
      selectedChartIds: datasetCharts.map((c) => c.id),
      selectedInsightIds: insights.map((i) => i.id),
    });
    onRecordExport({
      datasetId: dataset.id,
      datasetName: dataset.name,
      title: deckTitle,
      format: "pdf",
      audience,
    });
    setStatusMsg(`Downloaded executive PDF report: ${fileName}`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left: One-Click PowerPoint & PDF Generator */}
      <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
            Executive Presentation Generator
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            One-click editable PowerPoint (.pptx) built directly from your cleaned data, KPIs, charts, and approved insights.
          </p>
        </div>

        <div className="space-y-3">
          <input
            type="text"
            value={deckTitle}
            onChange={(e) => setDeckTitle(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <div className="grid grid-cols-3 gap-2.5">
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as DeckTheme)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="executive_light">Light Theme</option>
              <option value="slate_dark">Dark Theme</option>
              <option value="cobalt_modern">Cobalt Theme</option>
            </select>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as DeckOptions["audience"])}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="Founder">Founder</option>
              <option value="Manager">Manager</option>
              <option value="Analyst">Analyst</option>
              <option value="Investor">Investor</option>
            </select>
            <select
              value={slideCount}
              onChange={(e) => setSlideCount(Number(e.target.value))}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value={6}>6 Slides</option>
              <option value={8}>8 Slides</option>
              <option value={10}>10 Slides</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useAiNarrative}
              onChange={(e) => setUseAiNarrative(e.target.checked)}
            />
            Generate tailored AI executive summary bullets
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleExportPptx()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <Presentation className="w-3.5 h-3.5" />
            {generating ? "Generating..." : "Generate Executive Presentation"}
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>

        {statusMsg && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{statusMsg}</p>
        )}

        {exportsHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Recent Exports</p>
            {[...exportsHistory].reverse().slice(0, 4).map((e) => (
              <div key={e.id} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate">{e.title}</span>
                <span className="font-mono uppercase text-[11px] text-slate-400 shrink-0 ml-2">{e.format}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Tracked Business Decisions */}
      <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
              Decision Tracker ({decisions.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Turn accepted findings into tracked actions with owners and outcomes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Decision
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAdd} className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <input
              type="text"
              required
              value={decTitle}
              onChange={(e) => setDecTitle(e.target.value)}
              placeholder="Decision title"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={decOwner}
                onChange={(e) => setDecOwner(e.target.value)}
                placeholder="Owner"
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={decTarget}
                onChange={(e) => setDecTarget(e.target.value)}
                placeholder="Target KPI"
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              Save Decision
            </button>
          </form>
        )}

        {decisions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
            No decisions logged yet. Click “Track as Decision” on any insight in Live Analytics or add one above.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {decisions.map((d) => (
              <div key={d.id} className="py-3 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{d.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {d.owner} · Target: {d.targetValue}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDecision(d.id)}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Delete decision"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={d.status}
                    onChange={(e) => onUpdateDecision(d.id, { status: e.target.value as DecisionRecord["status"] })}
                    className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="proposed">Proposed</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <select
                    value={d.impactRating}
                    onChange={(e) => onUpdateDecision(d.id, { impactRating: e.target.value as DecisionRecord["impactRating"] })}
                    className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Pending">Outcome: Pending</option>
                    <option value="Positive">Outcome: Positive</option>
                    <option value="Neutral">Outcome: Neutral</option>
                    <option value="Negative">Outcome: Negative</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
