import React, { useMemo, useState } from "react";
import { ClipboardCheck, Plus, Trash2 } from "lucide-react";
import { MarketingDecision, MarketingDecisionCategory } from "../../types/mdia";
import { formatShortDate } from "../../lib/mdiaEngine";

interface MarketingDecisionsViewProps {
  decisions: MarketingDecision[];
  onAddDecision: (d: Omit<MarketingDecision, "id" | "decidedAt" | "updatedAt">) => void;
  onUpdateDecision: (id: string, patch: Partial<MarketingDecision>) => void;
  onDeleteDecision: (id: string) => void;
}

const CATEGORY_LABEL: Record<MarketingDecisionCategory, string> = {
  budget_increase: "Budget Increase",
  pause_campaign: "Pause / Cut Spend",
  audience_change: "Audience Targeting",
  creative_refresh: "Creative Refresh",
  bid_optimization: "Bid Optimization",
  other: "General",
};

export const MarketingDecisionsView: React.FC<MarketingDecisionsViewProps> = ({
  decisions,
  onAddDecision,
  onUpdateDecision,
  onDeleteDecision,
}) => {
  const [filter, setFilter] = useState<MarketingDecision["status"] | "all">("all");
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<MarketingDecisionCategory>("budget_increase");
  const [platform, setPlatform] = useState("Google Ads");
  const [campaign, setCampaign] = useState("");
  const [owner, setOwner] = useState("");
  const [expectedImpact, setExpectedImpact] = useState("");
  const [rationale, setRationale] = useState("");

  const visible = useMemo(() => {
    if (filter === "all") return decisions;
    return decisions.filter((d) => d.status === filter);
  }, [decisions, filter]);

  const completedPositive = decisions.filter(
    (d) => d.status === "completed" && d.impactRating === "Positive"
  ).length;
  const inProgressCount = decisions.filter((d) => d.status === "in_progress").length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddDecision({
      category,
      title: title.trim(),
      rationale: rationale.trim(),
      owner: owner.trim() || "Marketing Lead",
      platform,
      campaign: campaign.trim() || "All Campaigns",
      expectedImpact: expectedImpact.trim() || "TBD",
      actualOutcome: "",
      status: "proposed",
      impactRating: "Pending",
    });
    setTitle("");
    setCampaign("");
    setOwner("");
    setExpectedImpact("");
    setRationale("");
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Decisions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track every budget shift, paused campaign, and targeting change alongside its real business outcome
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Log Decision
        </button>
      </div>

      {/* Quick Counters & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <span>
            <strong className="text-slate-900 dark:text-white">{decisions.length}</strong> total
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-slate-900 dark:text-white">{inProgressCount}</strong> in progress
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-emerald-700 dark:text-emerald-400">{completedPositive}</strong> positive outcomes
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {(
            [
              ["all", "All"],
              ["proposed", "Proposed"],
              ["in_progress", "In Progress"],
              ["completed", "Completed"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Record Marketing Decision
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Increase Google Shopping budget by 25%"
              className="md:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MarketingDecisionCategory)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option>Google Ads</option>
              <option>Meta Ads</option>
              <option>GA4 Funnel</option>
              <option>Storewide</option>
            </select>
            <input
              type="text"
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
              placeholder="Campaign / Audience"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="Owner"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={expectedImpact}
              onChange={(e) => setExpectedImpact(e.target.value)}
              placeholder="Expected impact (e.g. +₹1.2L/wk)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="text"
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder="Why are we making this decision?"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              Save Decision
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-2 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
          <ClipboardCheck className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">No decisions logged yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click “Log Decision” on any opportunity or experiment winner so your weekly founder report reflects every action taken.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {visible.map((d) => (
            <div key={d.id} className="p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {CATEGORY_LABEL[d.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{d.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span>{d.owner}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatShortDate(d.decidedAt.slice(0, 10))}</span>
                  </div>
                  <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                    {d.title}
                  </h2>
                  {d.rationale && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {d.rationale}
                    </p>
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Expected impact: <strong className="text-slate-700 dark:text-slate-200">{d.expectedImpact}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteDecision(d.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer self-start"
                  aria-label="Delete decision"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={d.status}
                  onChange={(e) =>
                    onUpdateDecision(d.id, { status: e.target.value as MarketingDecision["status"] })
                  }
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="proposed">Status: Proposed</option>
                  <option value="in_progress">Status: In Progress</option>
                  <option value="completed">Status: Completed</option>
                  <option value="reverted">Status: Reverted</option>
                </select>
                <select
                  value={d.impactRating}
                  onChange={(e) =>
                    onUpdateDecision(d.id, {
                      impactRating: e.target.value as MarketingDecision["impactRating"],
                    })
                  }
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Pending">Outcome: Pending</option>
                  <option value="Positive">Outcome: Positive</option>
                  <option value="Neutral">Outcome: Neutral</option>
                  <option value="Negative">Outcome: Negative</option>
                </select>
                <input
                  type="text"
                  value={d.actualOutcome}
                  onChange={(e) => onUpdateDecision(d.id, { actualOutcome: e.target.value })}
                  placeholder="Measured business outcome..."
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
