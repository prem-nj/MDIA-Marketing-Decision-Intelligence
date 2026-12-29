import React, { useMemo, useState } from "react";
import { Download, FileText, Presentation } from "lucide-react";
import {
  DatasetProfile,
  DatasetRecord,
  DecisionRecord,
  ExportHistoryItem,
  InsightItem,
  ReportRecord,
  SavedChart,
} from "../types/datapilot";
import {
  DeckOptions,
  DeckTheme,
  generateExecutivePdf,
  generateExecutivePptx,
} from "../lib/pptxGenerator";
import { computeAdaptiveKPIs } from "../lib/insightsEngine";

interface ReportsViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  charts: SavedChart[];
  insights: InsightItem[];
  decisions: DecisionRecord[];
  exportsHistory: ExportHistoryItem[];
  reports: ReportRecord[];
  onRecordExport: (item: Omit<ExportHistoryItem, "id" | "createdAt">) => void;
  onAddReport: (r: Omit<ReportRecord, "id" | "createdAt">) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  dataset,
  profile,
  charts,
  insights,
  decisions,
  exportsHistory,
  reports,
  onRecordExport,
  onAddReport,
}) => {
  const [title, setTitle] = useState(`${dataset.name} — Executive Review`);
  const [theme, setTheme] = useState<DeckTheme>("executive_light");
  const [audience, setAudience] = useState<DeckOptions["audience"]>("Founder");
  const [detailLevel, setDetailLevel] = useState<DeckOptions["detailLevel"]>("standard");
  const [slideCount, setSlideCount] = useState<number>(10);
  const [selectedChartIds, setSelectedChartIds] = useState<string[]>(
    charts.filter((c) => c.datasetId === dataset.id && c.includeInDeck).map((c) => c.id)
  );
  const [selectedInsightIds, setSelectedInsightIds] = useState<string[]>(
    insights.filter((i) => i.includeInDeck).map((i) => i.id)
  );
  const [useAiNarrative, setUseAiNarrative] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [reportCadence, setReportCadence] = useState<ReportRecord["cadence"]>("weekly");

  const currentRows = useMemo(() => {
    const v = dataset.versions.find((x) => x.version === dataset.currentVersion);
    return v ? v.rows : dataset.rawRows;
  }, [dataset]);

  const kpis = useMemo(() => computeAdaptiveKPIs(currentRows, profile), [currentRows, profile]);
  const datasetCharts = charts.filter((c) => c.datasetId === dataset.id);

  const toggleId = (arr: string[], id: string, setter: (v: string[]) => void) => {
    setter(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  };

  const handleGeneratePptx = async () => {
    setGenerating(true);
    setStatusMsg(null);
    try {
      let narrative: DeckOptions["narrative"] | undefined;
      if (useAiNarrative) {
        const approvedCount = dataset.proposals.filter((p) => p.status === "approved").length;
        const res = await fetch("/api/ai/presentation-narrative", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            datasetName: dataset.name,
            audience,
            detailLevel,
            kpis: kpis.map((k) => ({ label: k.label, value: k.value })),
            cleaningSummary: `Quality moved from ${dataset.rawProfile.quality.overallScore}/100 to ${profile.quality.overallScore}/100 with ${approvedCount} approved cleaning operations.`,
            insights: insights
              .filter((i) => selectedInsightIds.includes(i.id))
              .slice(0, 6)
              .map((i) => ({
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
        title: title.trim() || `${dataset.name} Executive Review`,
        theme,
        audience,
        detailLevel,
        slideCount,
        selectedChartIds,
        selectedInsightIds,
        narrative,
      });

      onRecordExport({
        datasetId: dataset.id,
        datasetName: dataset.name,
        title: title.trim(),
        format: "pptx",
        audience,
        slideCount,
      });
      setStatusMsg(`Downloaded editable PowerPoint: ${fileName}`);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Failed to generate PowerPoint presentation.");
    } finally {
      setGenerating(false);
    }
  };

  const handleGeneratePdf = () => {
    const fileName = generateExecutivePdf(dataset, insights, decisions, {
      title: title.trim() || `${dataset.name} Executive Review`,
      theme,
      audience,
      detailLevel,
      slideCount,
      selectedChartIds,
      selectedInsightIds,
    });
    onRecordExport({
      datasetId: dataset.id,
      datasetName: dataset.name,
      title: title.trim(),
      format: "pdf",
      audience,
    });
    setStatusMsg(`Downloaded executive PDF report: ${fileName}`);
  };

  const handleSaveSnapshot = () => {
    onAddReport({
      datasetId: dataset.id,
      title: `${reportCadence.charAt(0).toUpperCase() + reportCadence.slice(1)} Report — ${dataset.name}`,
      cadence: reportCadence,
      summary: `${profile.rowCount.toLocaleString()} rows analyzed · Quality ${profile.quality.overallScore}/100 · ${insights.length} insights · ${decisions.length} tracked decisions.`,
      kpiSnapshot: kpis.map((k) => ({ label: k.label, value: k.value })),
    });
    setStatusMsg(`Saved ${reportCadence} analytical report snapshot.`);
  };

  const slideOutline = [
    "Executive Cover",
    "Executive Summary",
    "Dataset Overview & Schema",
    "Data Preprocessing Audit (Before vs After)",
    "Key Performance Indicators",
    "Performance Analysis (Editable Chart)",
    "Key Findings & Insights",
    "Opportunities & Risks",
    "Recommended Actions",
    "Conclusion & Next Steps",
  ].slice(0, slideCount);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Built directly from approved data in {dataset.name} (v{dataset.currentVersion})
          </p>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Reports & PowerPoint Generator
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGeneratePdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGeneratePptx()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Presentation className="w-3.5 h-3.5" />
            {generating ? "Generating Deck..." : "Generate Executive Presentation"}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 font-medium">
          {statusMsg}
        </div>
      )}

      {/* Presentation Customizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            PowerPoint Configuration
          </h2>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Presentation Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Theme</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as DeckTheme)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="executive_light">Executive Light</option>
                <option value="slate_dark">Slate Dark</option>
                <option value="cobalt_modern">Cobalt Modern</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Target Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as DeckOptions["audience"])}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="Founder">Founder</option>
                <option value="Manager">Manager</option>
                <option value="Analyst">Analyst</option>
                <option value="Investor">Investor</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Slides</label>
              <select
                value={slideCount}
                onChange={(e) => setSlideCount(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value={6}>6 slides (Brief)</option>
                <option value={8}>8 slides (Standard)</option>
                <option value={10}>10 slides (Complete)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Level of Detail</label>
              <select
                value={detailLevel}
                onChange={(e) => setDetailLevel(e.target.value as DeckOptions["detailLevel"])}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="concise">Concise</option>
                <option value="standard">Standard</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={useAiNarrative}
                onChange={(e) => setUseAiNarrative(e.target.checked)}
              />
              Tailor executive summary with AI narrative
            </label>
          </div>

          {/* Select Charts & Insights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Include Insights ({selectedInsightIds.length})
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {insights.map((ins) => (
                  <label key={ins.id} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedInsightIds.includes(ins.id)}
                      onChange={() => toggleId(selectedInsightIds, ins.id, setSelectedInsightIds)}
                      className="mt-0.5"
                    />
                    <span className="truncate">{ins.title}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Include Saved Charts ({selectedChartIds.length})
              </p>
              {datasetCharts.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  No custom saved charts yet. Slide 6 will automatically plot an editable native chart from your primary metric and segment.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {datasetCharts.map((c) => (
                    <label key={c.id} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedChartIds.includes(c.id)}
                        onChange={() => toggleId(selectedChartIds, c.id, setSelectedChartIds)}
                        className="mt-0.5"
                      />
                      <span className="truncate">{c.title}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Slide Blueprint */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Editable PPTX Deck Blueprint ({slideCount} slides)
          </h2>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {slideOutline.map((s, idx) => (
              <li key={s} className="py-2 flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-200">
                  <span className="font-mono text-slate-400 mr-2 tabular-nums">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {s}
                </span>
                <span className="text-[11px] text-slate-400">Editable</span>
              </li>
            ))}
          </ol>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2">
            Native PowerPoint charts, tables, and text blocks are generated client-side using PptxGenJS with zero fabricated figures.
          </p>
        </div>
      </div>

      {/* Scheduled / Custom Report Snapshots */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Analytical Report Snapshots
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Capture daily, weekly, monthly, or custom KPI snapshots for historical comparison.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reportCadence}
              onChange={(e) => setReportCadence(e.target.value as ReportRecord["cadence"])}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom</option>
            </select>
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Save Snapshot
            </button>
          </div>
        </div>
        {reports.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No report snapshots saved yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {[...reports].reverse().map((r) => (
              <div key={r.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{r.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.summary}</p>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {new Date(r.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export History */}
      {exportsHistory.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Export History ({exportsHistory.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Title</th>
                  <th className="px-4 py-2.5 font-medium">Dataset</th>
                  <th className="px-4 py-2.5 font-medium">Format</th>
                  <th className="px-4 py-2.5 font-medium">Audience</th>
                  <th className="px-5 py-2.5 font-medium text-right">Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...exportsHistory].reverse().map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-white">{ex.title}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{ex.datasetName}</td>
                    <td className="px-4 py-2.5 uppercase font-mono text-slate-600 dark:text-slate-300">
                      {ex.format}{ex.slideCount ? ` (${ex.slideCount} slides)` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{ex.audience}</td>
                    <td className="px-5 py-2.5 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(ex.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
