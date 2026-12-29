import React, { useState } from "react";
import { ArrowRight, FlaskConical, Plus, Trash2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MarketingExperiment, MdiaSettings } from "../../types/mdia";
import { evaluateExperiment, formatMoney, formatPct } from "../../lib/mdiaEngine";

interface ExperimentsViewProps {
  experiments: MarketingExperiment[];
  settings: MdiaSettings;
  darkMode: boolean;
  onAddExperiment: (exp: Omit<MarketingExperiment, "id" | "createdAt" | "updatedAt">) => void;
  onUpdateExperiment: (id: string, patch: Partial<MarketingExperiment>) => void;
  onDeleteExperiment: (id: string) => void;
  onPromoteToDecision: (exp: MarketingExperiment) => void;
}

const VERDICT_META = {
  winner_b: { label: "Variant B Wins", tone: "text-emerald-700 dark:text-emerald-400 font-semibold" },
  winner_a: { label: "Control A Wins", tone: "text-amber-700 dark:text-amber-400 font-semibold" },
  inconclusive: { label: "No Clear Winner Yet", tone: "text-slate-600 dark:text-slate-400 font-medium" },
  insufficient_data: { label: "Needs More Sessions", tone: "text-slate-500 dark:text-slate-400" },
};

export const ExperimentsView: React.FC<ExperimentsViewProps> = ({
  experiments,
  settings,
  darkMode,
  onAddExperiment,
  onUpdateExperiment,
  onDeleteExperiment,
  onPromoteToDecision,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [platform, setPlatform] = useState("Meta Ads");
  const [campaign, setCampaign] = useState("");
  const [variantAName, setVariantAName] = useState("Control (Existing Ad)");
  const [variantBName, setVariantBName] = useState("Variant B (New Creative)");

  const cur = settings.currency;
  const axisColor = darkMode ? "#94A3B8" : "#64748B";
  const gridColor = darkMode ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.07)";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    onAddExperiment({
      title: title.trim(),
      hypothesis: hypothesis.trim() || "New variant improves conversion rate and revenue per session.",
      platform,
      campaign: campaign.trim() || "General",
      status: "running",
      variantAName: variantAName.trim() || "Control A",
      variantBName: variantBName.trim() || "Variant B",
      variantASessions: 0,
      variantAConversions: 0,
      variantARevenue: 0,
      variantBSessions: 0,
      variantBConversions: 0,
      variantBRevenue: 0,
      startDate: today,
      endDate: "",
    });
    setTitle("");
    setHypothesis("");
    setCampaign("");
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Experiments
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Test Control A vs Variant B changes with automatic conversion rate lift, revenue delta, and significance testing
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          New Experiment
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Create A/B Experiment
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Experiment name (e.g. UGC Video vs Static Carousel)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option>Meta Ads</option>
                <option>Google Ads</option>
                <option>Landing Page (GA4)</option>
                <option>Email / Retention</option>
              </select>
              <input
                type="text"
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
                placeholder="Campaign name"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <input
            type="text"
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="Hypothesis: If we change X, then conversion rate / revenue will improve because Y"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={variantAName}
              onChange={(e) => setVariantAName(e.target.value)}
              placeholder="Variant A (Control)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={variantBName}
              onChange={(e) => setVariantBName(e.target.value)}
              placeholder="Variant B (Challenger)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              Launch Experiment
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {experiments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2.5">
          <FlaskConical className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No experiments running yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Create an A/B test directly from any recommendation in Opportunities, or click “New Experiment” above to compare an existing ad against a new variant.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {experiments.map((exp) => {
            const ev = evaluateExperiment(exp);
            const verdictMeta = VERDICT_META[ev.verdict];
            const chartData = [
              { name: exp.variantAName.slice(0, 18), cvr: Number(ev.cvrA.toFixed(2)), revenue: exp.variantARevenue },
              { name: exp.variantBName.slice(0, 18), cvr: Number(ev.cvrB.toFixed(2)), revenue: exp.variantBRevenue },
            ];

            return (
              <div
                key={exp.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{exp.platform}</span>
                      <span aria-hidden="true">·</span>
                      <span>{exp.campaign}</span>
                      <span aria-hidden="true">·</span>
                      <span className={verdictMeta.tone}>{verdictMeta.label}</span>
                      {ev.confidencePct !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{ev.confidencePct.toFixed(1)}% conf.</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                      {exp.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{exp.hypothesis}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={exp.status}
                      onChange={(e) =>
                        onUpdateExperiment(exp.id, {
                          status: e.target.value as MarketingExperiment["status"],
                        })
                      }
                      aria-label="Experiment status"
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="draft">Draft</option>
                      <option value="running">Running</option>
                      <option value="paused">Paused</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onDeleteExperiment(exp.id)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      aria-label="Delete experiment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Variant A vs Variant B Table + Chart */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-8 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-left">
                          <th className="py-2 pr-3 font-medium">Variant</th>
                          <th className="py-2 px-2 font-medium text-right">Sessions / Clicks</th>
                          <th className="py-2 px-2 font-medium text-right">Conversions</th>
                          <th className="py-2 px-2 font-medium text-right">Revenue ({cur})</th>
                          <th className="py-2 pl-2 font-medium text-right">CVR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        <tr>
                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                            A · {exp.variantAName}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={exp.variantASessions}
                              onChange={(e) =>
                                onUpdateExperiment(exp.id, {
                                  variantASessions: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-24 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={exp.variantAConversions}
                              onChange={(e) =>
                                onUpdateExperiment(exp.id, {
                                  variantAConversions: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-20 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={exp.variantARevenue}
                              onChange={(e) =>
                                onUpdateExperiment(exp.id, {
                                  variantARevenue: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-28 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                            {ev.cvrA.toFixed(2)}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                            B · {exp.variantBName}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={exp.variantBSessions}
                              onChange={(e) =>
                                onUpdateExperiment(exp.id, {
                                  variantBSessions: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-24 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={exp.variantBConversions}
                              onChange={(e) =>
                                onUpdateExperiment(exp.id, {
                                  variantBConversions: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-20 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={exp.variantBRevenue}
                              onChange={(e) =>
                                onUpdateExperiment(exp.id, {
                                  variantBRevenue: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-28 text-right font-mono tabular-nums px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                            {ev.cvrB.toFixed(2)}%
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="lg:col-span-4 h-[120px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                        <XAxis type="number" tick={{ fill: axisColor, fontSize: 10 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" tick={{ fill: axisColor, fontSize: 10 }} width={92} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(v: unknown) => [`${v}%`, "CVR"]} />
                        <Bar dataKey="cvr" fill="#2563EB" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Statistical Readout & Promote Action */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <p className="text-slate-700 dark:text-slate-300">{ev.summary}</p>
                    <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      CVR Lift: {formatPct(ev.cvrLiftPct)} · Revenue Delta: {ev.revenueDelta >= 0 ? "+" : ""}
                      {formatMoney(ev.revenueDelta, cur)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPromoteToDecision(exp)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Log Result as Decision
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
