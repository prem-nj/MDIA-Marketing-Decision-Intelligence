import React, { useState } from "react";
import { Check, Copy, Download, Presentation } from "lucide-react";
import { DatasetRecord, DecisionRecord, InsightItem, SavedChart } from "../../types/datapilot";
import {
  MarketingDecision,
  MarketingExperiment,
  MarketingOpportunity,
  MarketingSummary,
  MdiaSettings,
} from "../../types/mdia";
import {
  evaluateExperiment,
  formatMoney,
  formatPct,
  formatRatio,
  formatShortDate,
  formatWeeklyFounderReport,
} from "../../lib/mdiaEngine";
import { generateExecutivePdf, generateExecutivePptx } from "../../lib/pptxGenerator";

interface WeeklyReportsViewProps {
  summary: MarketingSummary;
  settings: MdiaSettings;
  opportunities: MarketingOpportunity[];
  experiments: MarketingExperiment[];
  decisions: MarketingDecision[];
  primaryDataset: DatasetRecord | null;
  savedCharts: SavedChart[];
  onGoToData: () => void;
}

export const WeeklyReportsView: React.FC<WeeklyReportsViewProps> = ({
  summary,
  settings,
  opportunities,
  experiments,
  decisions,
  primaryDataset,
  savedCharts,
  onGoToData,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportingPptx, setExportingPptx] = useState(false);
  const cur = settings.currency;

  if (!summary.hasData) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-3">
        <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-white">
          No report data available yet
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Upload your marketing CSV files to generate a founder-ready weekly report with performance numbers, decisions made, and business outcomes.
        </p>
        <button
          type="button"
          onClick={onGoToData}
          className="mt-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
        >
          Go to Data Sources
        </button>
      </div>
    );
  }

  const handleCopySummary = async () => {
    const text = formatWeeklyFounderReport(summary, settings, opportunities, experiments, decisions);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setExportStatus("Could not copy automatically.");
    }
  };

  const toDeckRecords = () => {
    const insights: InsightItem[] = opportunities.slice(0, 6).map((o) => ({
      id: o.id,
      datasetId: primaryDataset?.id || "mdia",
      title: o.title,
      category: o.kind === "waste" ? "risk" : "opportunity",
      finding: o.finding,
      supportingEvidence: o.evidence,
      businessImpact: `${o.impactType === "savings" ? "Save" : "+"} ${formatMoney(o.estimatedImpact, cur)}/week`,
      confidence: o.confidence,
      recommendedAction: o.recommendedAction,
      limitation: "Weekly projection assumes stable auction dynamics.",
      status: "accepted",
      includeInDeck: true,
      createdAt: new Date().toISOString(),
      source: "statistical",
    }));

    const mappedDecisions: DecisionRecord[] = decisions.map((d) => ({
      id: d.id,
      datasetId: primaryDataset?.id || "mdia",
      title: d.title,
      description: d.rationale,
      owner: d.owner,
      targetMetric: d.platform,
      baselineValue: "Weekly baseline",
      targetValue: d.expectedImpact,
      actualOutcome: d.actualOutcome || "Pending",
      status: d.status === "reverted" ? "archived" : d.status,
      impactRating: d.impactRating,
      dueDate: "",
      createdAt: d.decidedAt,
      updatedAt: d.updatedAt,
    }));

    return { insights, mappedDecisions };
  };

  const handleExportPdf = () => {
    if (!primaryDataset) return;
    const { insights, mappedDecisions } = toDeckRecords();
    const fname = generateExecutivePdf(primaryDataset, insights, mappedDecisions, {
      title: `${settings.brandName} — Weekly Marketing Report`,
      theme: "executive_light",
      audience: "Founder",
      detailLevel: "standard",
      slideCount: 8,
      selectedChartIds: savedCharts.map((c) => c.id),
      selectedInsightIds: insights.map((i) => i.id),
    });
    setExportStatus(`Exported ${fname}`);
  };

  const handleExportPptx = async () => {
    if (!primaryDataset) return;
    setExportingPptx(true);
    setExportStatus(null);
    try {
      const { insights, mappedDecisions } = toDeckRecords();
      const fname = await generateExecutivePptx(primaryDataset, savedCharts, insights, mappedDecisions, {
        title: `${settings.brandName} — Weekly Marketing Deck`,
        theme: "executive_light",
        audience: "Founder",
        detailLevel: "standard",
        slideCount: 8,
        selectedChartIds: savedCharts.map((c) => c.id),
        selectedInsightIds: insights.map((i) => i.id),
        narrative: {
          executiveSummaryBullets: [
            `Weekly Revenue: ${formatMoney(summary.kpis.revenue.current, cur)} (${formatPct(summary.kpis.revenue.deltaPct)} WoW)`,
            `Ad Spend: ${formatMoney(summary.kpis.spend.current, cur)} at ${formatRatio(summary.kpis.roas.current)} ROAS and ${formatRatio(summary.kpis.mer.current)} MER`,
            `CPA: ${formatMoney(summary.kpis.cpa.current, cur)} across ${summary.kpis.conversions.current.toLocaleString()} conversions`,
            `${decisions.length} decisions logged; ${experiments.length} experiments tracked this week`,
          ],
          overallConclusion: `Focus capital on high-ROAS winners while eliminating underperforming ad sets identified in Opportunities.`,
          opportunities: opportunities.slice(0, 4).map((o) => `${o.title} (${formatMoney(o.estimatedImpact, cur)} ${o.impactType})`),
          risks: opportunities.filter((o) => o.kind === "waste").slice(0, 3).map((o) => o.finding),
          nextSteps: decisions.slice(0, 4).map((d) => `${d.title} (${d.owner})`),
        },
      });
      setExportStatus(`Downloaded editable PowerPoint: ${fname}`);
    } catch (e) {
      setExportStatus(e instanceof Error ? e.message : "Could not export deck.");
    } finally {
      setExportingPptx(false);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Weekly Report
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Founder summary for {formatShortDate(summary.currentStart)} – {formatShortDate(summary.currentEnd)} · Scheduled every {settings.reportDay}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied Summary" : "Copy for Email / WhatsApp"}
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            disabled={exportingPptx}
            onClick={() => void handleExportPptx()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Presentation className="w-3.5 h-3.5" />
            {exportingPptx ? "Building..." : "Export PPTX Deck"}
          </button>
        </div>
      </div>

      {exportStatus && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{exportStatus}</p>
      )}

      {/* Printable Founder Report Sheet */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-white">
              {settings.brandName} — Founder Weekly Briefing
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatShortDate(summary.currentStart)} – {formatShortDate(summary.currentEnd)}
              {summary.hasPreviousWeek && ` vs ${formatShortDate(summary.previousStart)} – ${formatShortDate(summary.previousEnd)}`}
            </p>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            Prepared {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </span>
        </div>

        {/* Performance Numbers */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            01. Performance Numbers
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-1">
            {[
              { label: "Revenue", val: formatMoney(summary.kpis.revenue.current, cur), delta: formatPct(summary.kpis.revenue.deltaPct) },
              { label: "Ad Spend", val: formatMoney(summary.kpis.spend.current, cur), delta: formatPct(summary.kpis.spend.deltaPct) },
              { label: "ROAS", val: formatRatio(summary.kpis.roas.current), delta: formatPct(summary.kpis.roas.deltaPct) },
              { label: "MER", val: formatRatio(summary.kpis.mer.current), delta: formatPct(summary.kpis.mer.deltaPct) },
              { label: "CPA", val: formatMoney(summary.kpis.cpa.current, cur), delta: formatPct(summary.kpis.cpa.deltaPct) },
            ].map((m) => (
              <div key={m.label}>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</p>
                <p className="text-xl font-display font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {m.val}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {summary.hasPreviousWeek ? `${m.delta} WoW` : "Current period"}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Channel Breakdown */}
        {summary.channels.length > 0 && (
          <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              02. Channel Outcomes
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Channel</th>
                    <th className="py-2 px-3 font-medium text-right">Spend</th>
                    <th className="py-2 px-3 font-medium text-right">Revenue</th>
                    <th className="py-2 px-3 font-medium text-right">ROAS</th>
                    <th className="py-2 px-3 font-medium text-right">CPA</th>
                    <th className="py-2 pl-3 font-medium text-right">Spend Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {summary.channels.map((c) => (
                    <tr key={c.platform}>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{c.platform}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatMoney(c.spend, cur)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatMoney(c.revenue, cur)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatRatio(c.roas)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatMoney(c.cpa, cur)}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums">{c.shareOfSpend.toFixed(0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Decisions Made */}
        <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            03. Decisions Made & Business Outcomes ({decisions.length})
          </h3>
          {decisions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No decisions logged yet. Log decisions from Opportunities or the Decisions tab to include them in the weekly report.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {decisions.map((d) => (
                <div key={d.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{d.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {d.platform} · Owner: {d.owner} · Expected: {d.expectedImpact}
                    </p>
                  </div>
                  <div className="text-[11px] sm:text-right shrink-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 capitalize">
                      {d.status.replace("_", " ")} · {d.impactRating}
                    </p>
                    {d.actualOutcome && (
                      <p className="text-slate-500 dark:text-slate-400">{d.actualOutcome}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Experiments Snapshot */}
        <section className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            04. Experiments & Learning ({experiments.length})
          </h3>
          {experiments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No A/B experiments logged for this period.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {experiments.map((e) => {
                const ev = evaluateExperiment(e);
                return (
                  <div key={e.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{e.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{ev.summary}</p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                      A {ev.cvrA.toFixed(2)}% vs B {ev.cvrB.toFixed(2)}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
