import React from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Lightbulb,
  MessageSquareText,
  Upload,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  MarketingOpportunity,
  MarketingSummary,
  MdiaSettings,
} from "../../types/mdia";
import {
  formatMoney,
  formatPct,
  formatRatio,
  formatShortDate,
} from "../../lib/mdiaEngine";

interface TodayDashboardProps {
  summary: MarketingSummary;
  settings: MdiaSettings;
  opportunities: MarketingOpportunity[];
  darkMode: boolean;
  hasAnyDataset: boolean;
  onGoToData: () => void;
  onGoToOpportunities: () => void;
  onOpenAnalyst: () => void;
  onUploadClick: () => void;
  onLoadDemo: () => void;
}

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  scale: { label: "Scale", className: "text-emerald-700 dark:text-emerald-400 font-medium" },
  healthy: { label: "Healthy", className: "text-slate-600 dark:text-slate-400" },
  optimize: { label: "Optimize", className: "text-amber-700 dark:text-amber-400 font-medium" },
  waste: { label: "Wasting", className: "text-rose-700 dark:text-rose-400 font-medium" },
};

export const TodayDashboard: React.FC<TodayDashboardProps> = ({
  summary,
  settings,
  opportunities,
  darkMode,
  hasAnyDataset,
  onGoToData,
  onGoToOpportunities,
  onOpenAnalyst,
  onUploadClick,
  onLoadDemo,
}) => {
  const cur = settings.currency;
  const openOps = opportunities.filter((o) => o.status === "open");
  const totalSavings = openOps
    .filter((o) => o.impactType === "savings")
    .reduce((a, b) => a + b.estimatedImpact, 0);
  const totalUpside = openOps
    .filter((o) => o.impactType === "revenue")
    .reduce((a, b) => a + b.estimatedImpact, 0);

  if (!summary.hasData) {
    return (
      <div className="max-w-3xl mx-auto py-12 space-y-8">
        <div className="text-center space-y-2.5">
          <h1 className="text-3xl font-display font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
            Turn marketing data into clear revenue decisions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            No data is pre-loaded. Upload CSV exports from Google Ads, Meta Ads, GA4, or Store Orders to track Revenue, Spend, ROAS, MER, CPA, automatically spot wasted budget, and run A/B experiments.
          </p>
        </div>

        <div
          onClick={onUploadClick}
          className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center hover:border-blue-500 transition-colors cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <Upload className="w-6 h-6" />
          </div>
          <p className="text-base font-display font-semibold text-slate-900 dark:text-white">
            Upload your marketing CSV files
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Automatically matches Google Ads, Meta Ads, Web Analytics (GA4), and Store Orders by columns
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUploadClick();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Upload CSV Files
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onGoToData();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Connect Sources
            </button>
          </div>
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          <span>Want to preview MDIA with sample e-commerce data (₹3.6L spend, ₹18.4L revenue)? </span>
          <button
            type="button"
            onClick={onLoadDemo}
            className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
          >
            Load demo dataset
          </button>
        </div>
      </div>
    );
  }

  const kpiCards: Array<{
    label: string;
    value: string;
    deltaPct: number | null;
    invertGood?: boolean;
    note: string;
  }> = [
    {
      label: "Revenue",
      value: formatMoney(summary.kpis.revenue.current, cur),
      deltaPct: summary.kpis.revenue.deltaPct,
      note:
        summary.revenueSource === "store_orders"
          ? "Store orders"
          : summary.revenueSource === "ad_platforms"
          ? "Ad attributed"
          : "GA4 reported",
    },
    {
      label: "Ad Spend",
      value: formatMoney(summary.kpis.spend.current, cur),
      deltaPct: summary.kpis.spend.deltaPct,
      invertGood: false,
      note: `${summary.channels.length} active ${summary.channels.length === 1 ? "channel" : "channels"}`,
    },
    {
      label: "ROAS",
      value: formatRatio(summary.kpis.roas.current),
      deltaPct: summary.kpis.roas.deltaPct,
      note: `Target ${formatRatio(settings.targetRoas)}`,
    },
    {
      label: "MER",
      value: formatRatio(summary.kpis.mer.current),
      deltaPct: summary.kpis.mer.deltaPct,
      note: `Target ${formatRatio(settings.targetMer)}`,
    },
    {
      label: "CPA",
      value: formatMoney(summary.kpis.cpa.current, cur),
      deltaPct: summary.kpis.cpa.deltaPct,
      invertGood: true,
      note: `Ceiling ${formatMoney(settings.targetCpa, cur)}`,
    },
  ];

  const axisColor = darkMode ? "#94A3B8" : "#64748B";
  const gridColor = darkMode ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.07)";
  const tooltipStyle = {
    backgroundColor: darkMode ? "#0F172A" : "#FFFFFF",
    border: `1px solid ${darkMode ? "#334155" : "#E2E8F0"}`,
    borderRadius: "8px",
    color: darkMode ? "#F1F5F9" : "#0F172A",
    fontSize: "12px",
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Today
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {formatShortDate(summary.currentStart)} – {formatShortDate(summary.currentEnd)}
            {summary.hasPreviousWeek
              ? ` · Compared with ${formatShortDate(summary.previousStart)} – ${formatShortDate(summary.previousEnd)}`
              : " · Add 10+ days of data to enable week-over-week comparison"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasAnyDataset && (
            <button
              type="button"
              onClick={onOpenAnalyst}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Ask AI Analyst
            </button>
          )}
          <button
            type="button"
            onClick={onGoToOpportunities}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Review {openOps.length} Opportunities
          </button>
        </div>
      </div>

      {/* 5 Core MDIA KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((k) => {
          const hasDelta = k.deltaPct !== null && summary.hasPreviousWeek;
          const isPositive = (k.deltaPct ?? 0) >= 0;
          const isGood = k.invertGood ? !isPositive : isPositive;
          return (
            <div
              key={k.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
              <p className="mt-1.5 text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {k.value}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] tabular-nums">
                {hasDelta ? (
                  <span
                    className={`inline-flex items-center gap-0.5 font-medium ${
                      isGood
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-rose-700 dark:text-rose-400"
                    }`}
                  >
                    {isPositive ? (
                      <ArrowUpRight className="w-3 h-3" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3" />
                    )}
                    {formatPct(k.deltaPct)} WoW
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">{k.note}</span>
                )}
              </div>
              {hasDelta && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                  {k.note}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Actionable Decision Summary Strip */}
      {openOps.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-white">
              {openOps.length} actions detected this week
            </span>
            <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
            <span>
              Up to <strong className="font-mono tabular-nums text-rose-700 dark:text-rose-400">{formatMoney(totalSavings, cur)}</strong> waste to cut
            </span>
            <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
            <span>
              <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatMoney(totalUpside, cur)}</strong> projected upside
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToOpportunities}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Opportunities
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Charts Row: Revenue vs Spend Trend + Channel Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Daily Revenue vs Ad Spend
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {summary.totalDays}-day view across all connected sources
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Blue: Revenue</span>
              <span>Amber: Spend</span>
            </div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.daily} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatMoney(Number(v), cur)}
                  width={62}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: unknown, name: unknown) => [
                    formatMoney(Number(val), cur, false),
                    name === "revenue" ? "Revenue" : "Ad Spend",
                  ]}
                />
                <Area type="monotone" dataKey="revenue" stroke="#2563EB" fill="#2563EB" fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="spend" stroke="#D97706" fill="#D97706" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Channel Efficiency
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
            Current week spend vs revenue by platform
          </p>
          {summary.channels.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              Upload Google Ads or Meta Ads CSV to compare channels.
            </div>
          ) : (
            <>
              <div className="h-[170px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.channels} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="platform" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatMoney(Number(v), cur)}
                      width={58}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: unknown, name: unknown) => [
                        formatMoney(Number(val), cur, false),
                        name === "spend" ? "Spend" : "Revenue",
                      ]}
                    />
                    <Bar dataKey="spend" fill="#D97706" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="revenue" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {summary.channels.map((ch) => (
                  <div key={ch.platform} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{ch.platform}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                      ROAS {formatRatio(ch.roas)} · CPA {formatMoney(ch.cpa, cur)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Campaign Performance Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Campaign Performance (This Week)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Ranked by spend · Flagged against {formatRatio(settings.targetRoas)} target ROAS and {formatMoney(settings.targetCpa, cur)} target CPA
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToOpportunities}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            See recommended actions
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-left">
                <th className="py-2.5 px-4 font-medium">Campaign</th>
                <th className="py-2.5 px-3 font-medium">Channel</th>
                <th className="py-2.5 px-3 font-medium text-right">Spend</th>
                <th className="py-2.5 px-3 font-medium text-right">Revenue</th>
                <th className="py-2.5 px-3 font-medium text-right">ROAS</th>
                <th className="py-2.5 px-3 font-medium text-right">Conv.</th>
                <th className="py-2.5 px-3 font-medium text-right">CPA</th>
                <th className="py-2.5 px-4 font-medium text-right">Signal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.campaigns.map((c) => {
                const st = STATUS_LABEL[c.status] || STATUS_LABEL.healthy;
                return (
                  <tr key={c.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {c.campaign}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {c.platform}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMoney(c.spend, cur)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(c.revenue, cur)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatRatio(c.roas)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {c.conversions.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMoney(c.cpa, cur)}
                    </td>
                    <td className={`py-2.5 px-4 text-right whitespace-nowrap ${st.className}`}>
                      {st.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
