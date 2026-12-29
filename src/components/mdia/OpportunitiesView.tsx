import React, { useMemo, useState } from "react";
import { CheckCircle2, FlaskConical, TrendingDown, TrendingUp, Users, Wrench } from "lucide-react";
import {
  MarketingOpportunity,
  MdiaSettings,
  OpportunityKind,
} from "../../types/mdia";
import { formatMoney } from "../../lib/mdiaEngine";

interface OpportunitiesViewProps {
  opportunities: MarketingOpportunity[];
  settings: MdiaSettings;
  hasData: boolean;
  onCreateExperiment: (opp: MarketingOpportunity) => void;
  onCreateDecision: (opp: MarketingOpportunity) => void;
  onDismiss: (oppId: string) => void;
  onGoToData: () => void;
}

const KIND_META: Record<
  OpportunityKind,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  waste: { label: "Wasted Spend", icon: TrendingDown, tone: "text-rose-700 dark:text-rose-400" },
  scale: { label: "Scale Winner", icon: TrendingUp, tone: "text-emerald-700 dark:text-emerald-400" },
  audience: { label: "Audience Issue", icon: Users, tone: "text-amber-700 dark:text-amber-400" },
  optimization: { label: "Optimize", icon: Wrench, tone: "text-blue-700 dark:text-blue-400" },
};

export const OpportunitiesView: React.FC<OpportunitiesViewProps> = ({
  opportunities,
  settings,
  hasData,
  onCreateExperiment,
  onCreateDecision,
  onDismiss,
  onGoToData,
}) => {
  const [filter, setFilter] = useState<OpportunityKind | "all">("all");
  const cur = settings.currency;

  const visible = useMemo(() => {
    const active = opportunities.filter((o) => o.status !== "dismissed");
    if (filter === "all") return active;
    return active.filter((o) => o.kind === filter);
  }, [opportunities, filter]);

  const openOps = opportunities.filter((o) => o.status === "open");
  const totalSavings = openOps
    .filter((o) => o.impactType === "savings")
    .reduce((a, b) => a + b.estimatedImpact, 0);
  const totalUpside = openOps
    .filter((o) => o.impactType === "revenue")
    .reduce((a, b) => a + b.estimatedImpact, 0);

  if (!hasData) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-3">
        <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-white">
          No marketing data uploaded yet
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Upload Google Ads, Meta Ads, or GA4 exports to automatically detect wasting campaigns, scale winners, and audience targeting gaps.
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Opportunities
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Automatically surfaced issues and growth levers with estimated weekly financial impact and confidence
          </p>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {(
            [
              ["all", "All"],
              ["waste", "Waste"],
              ["scale", "Scale"],
              ["audience", "Audience"],
              ["optimization", "Optimize"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filter === id
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Open Opportunities</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900 dark:text-white">
            {openOps.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Recoverable Waste / Week</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-rose-700 dark:text-rose-400">
            {formatMoney(totalSavings, cur)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Projected Revenue Upside / Week</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatMoney(totalUpside, cur)}
          </p>
        </div>
      </div>

      {/* Opportunities List */}
      {visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No opportunities in this category
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All campaigns are tracking within your configured ROAS ({settings.targetRoas}x) and CPA ({formatMoney(settings.targetCpa, cur)}) guardrails.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((opp) => {
            const meta = KIND_META[opp.kind];
            const Icon = meta.icon;
            return (
              <div
                key={opp.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className={`inline-flex items-center gap-1 font-medium ${meta.tone}`}>
                      <Icon className="w-3.5 h-3.5" />
                      {meta.label}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400">{opp.platform}</span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400">{opp.confidence} confidence</span>
                    {opp.status !== "open" && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="font-medium text-blue-600 dark:text-blue-400 capitalize">
                          {opp.status === "testing" ? "In Experiment" : "Logged as Decision"}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                    {opp.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {opp.finding}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {opp.evidence}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 pt-1">
                    <span className="font-medium">Recommended action:</span> {opp.recommendedAction}
                  </p>
                </div>

                {/* Right Impact & Direct Actions */}
                <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 lg:min-w-[210px] pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                  <div className="lg:text-right">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Est. Weekly {opp.impactType === "savings" ? "Savings" : "Revenue"}
                    </p>
                    <p
                      className={`text-xl font-display font-semibold tabular-nums ${
                        opp.impactType === "savings"
                          ? "text-rose-700 dark:text-rose-400"
                          : "text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      {opp.impactType === "savings" ? "Save " : "+"}
                      {formatMoney(opp.estimatedImpact, cur)}
                    </p>
                  </div>

                  <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2">
                    <button
                      type="button"
                      onClick={() => onCreateExperiment(opp)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      Create Experiment
                    </button>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => onCreateDecision(opp)}
                        className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Log Decision
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismiss(opp.id)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
