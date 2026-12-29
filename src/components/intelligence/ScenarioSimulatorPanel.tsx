import React, { useMemo, useState } from "react";
import { Bookmark, RotateCcw, Trash2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DataRow, DatasetProfile } from "../../types/datapilot";
import { CurrencyCode } from "../../types/mdia";
import {
  DEFAULT_SCENARIO_INPUTS,
  formatSmartMetric,
  runScenarioSimulation,
  SavedScenarioRecord,
  ScenarioInputs,
} from "../../lib/intelligenceEngine";
import { formatMoney } from "../../lib/mdiaEngine";

interface ScenarioSimulatorPanelProps {
  datasetId: string;
  rows: DataRow[];
  profile: DatasetProfile;
  currency: CurrencyCode;
  darkMode: boolean;
  savedScenarios: SavedScenarioRecord[];
  onSaveScenario: (scenario: Omit<SavedScenarioRecord, "id" | "createdAt">) => void;
  onDeleteScenario: (id: string) => void;
}

const PRESETS: Array<{ label: string; inputs: ScenarioInputs }> = [
  { label: "Baseline", inputs: { volumePct: 0, pricePct: 0, spendPct: 0, efficiencyPct: 0 } },
  { label: "Cut Waste -15%", inputs: { volumePct: 0, pricePct: 0, spendPct: -15, efficiencyPct: 8 } },
  { label: "Price Lift +8%", inputs: { volumePct: 0, pricePct: 8, spendPct: 0, efficiencyPct: 0 } },
  { label: "Aggressive Scale", inputs: { volumePct: 25, pricePct: 3, spendPct: 30, efficiencyPct: 10 } },
];

export const ScenarioSimulatorPanel: React.FC<ScenarioSimulatorPanelProps> = ({
  datasetId,
  rows,
  profile,
  currency,
  darkMode,
  savedScenarios,
  onSaveScenario,
  onDeleteScenario,
}) => {
  const [inputs, setInputs] = useState<ScenarioInputs>(DEFAULT_SCENARIO_INPUTS);
  const [revenueColOverride, setRevenueColOverride] = useState<string>("");
  const [scenarioName, setScenarioName] = useState("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const sim = useMemo(
    () => runScenarioSimulation(rows, profile, inputs, revenueColOverride || undefined),
    [rows, profile, inputs, revenueColOverride]
  );

  const dsScenarios = useMemo(
    () => savedScenarios.filter((s) => s.datasetId === datasetId),
    [savedScenarios, datasetId]
  );

  const axisColor = darkMode ? "#94A3B8" : "#64748B";
  const gridColor = darkMode ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.07)";
  const tooltipStyle = {
    backgroundColor: darkMode ? "#0F172A" : "#FFFFFF",
    border: `1px solid ${darkMode ? "#334155" : "#E2E8F0"}`,
    borderRadius: "8px",
    color: darkMode ? "#F1F5F9" : "#0F172A",
    fontSize: "12px",
  };

  if (!sim) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
        Upload a dataset with numeric columns to run What-if Scenario simulations.
      </div>
    );
  }

  const chartData = [
    {
      metric: "Revenue",
      Baseline: Math.round(sim.baseline.revenue),
      Projected: Math.round(sim.projected.revenue),
    },
    {
      metric: sim.hasCostColumn ? "Spend / Cost" : "Est. Cost",
      Baseline: Math.round(sim.baseline.cost),
      Projected: Math.round(sim.projected.cost),
    },
    {
      metric: "Net Profit",
      Baseline: Math.round(sim.baseline.profit),
      Projected: Math.round(sim.projected.profit),
    },
  ];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = scenarioName.trim() || `Scenario ${dsScenarios.length + 1}`;
    onSaveScenario({
      datasetId,
      name,
      inputs: { ...inputs },
      revenueBaseline: sim.baseline.revenue,
      revenueProjected: sim.projected.revenue,
      revenueLow: sim.projected.revenueLow,
      revenueHigh: sim.projected.revenueHigh,
      costBaseline: sim.baseline.cost,
      costProjected: sim.projected.cost,
      profitBaseline: sim.baseline.profit,
      profitProjected: sim.projected.profit,
      efficiencyLabel: sim.baseline.efficiencyLabel,
      efficiencyBaseline: sim.baseline.efficiency,
      efficiencyProjected: sim.projected.efficiency,
    });
    setScenarioName("");
    setSavedNotice(`Saved "${name}" for side-by-side comparison.`);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const fmtVal = (v: number) => formatMoney(v, currency, true);
  const deltaPct = (cur: number, base: number) =>
    base !== 0 ? `${cur - base >= 0 ? "+" : ""}${(((cur - base) / Math.abs(base)) * 100).toFixed(1)}%` : "—";

  const sliders: Array<{
    key: keyof ScenarioInputs;
    label: string;
    hint: string;
    min: number;
    max: number;
  }> = [
    { key: "volumePct", label: "Volume / Orders Change", hint: sim.volumeCol ? `Adjusts ${sim.volumeCol}` : "Adjusts record volume", min: -50, max: 100 },
    { key: "pricePct", label: "Price / AOV Adjustment", hint: "Includes -0.35 elasticity haircut", min: -30, max: 50 },
    { key: "spendPct", label: "Spend / Cost Change", hint: sim.costCol ? `Adjusts ${sim.costCol}` : "Adjusts estimated cost", min: -50, max: 100 },
    { key: "efficiencyPct", label: "Conversion / Yield Lift", hint: "Retention or CVR improvement", min: -30, max: 50 },
  ];

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Target Metric + Presets */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="text-slate-500 dark:text-slate-400">Primary Outcome</label>
          <select
            value={revenueColOverride || sim.revenueCol}
            onChange={(e) => setRevenueColOverride(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {profile.numericColumns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setInputs(p.inputs)}
              className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setInputs(DEFAULT_SCENARIO_INPUTS)}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            title="Reset sliders"
            aria-label="Reset scenario sliders"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Variable Sliders + Save Form */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Modify Business Variables
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Drag sliders to compare hypothetical outcomes against baseline
            </p>
          </div>

          <div className="space-y-4">
            {sliders.map((s) => {
              const val = inputs[s.key];
              return (
                <div key={s.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-medium text-slate-800 dark:text-slate-200">{s.label}</span>
                      <span className="text-[11px] text-slate-400 ml-1.5">{s.hint}</span>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        val > 0
                          ? "text-emerald-700 dark:text-emerald-400"
                          : val < 0
                          ? "text-rose-700 dark:text-rose-400"
                          : "text-slate-500"
                      }`}
                    >
                      {val > 0 ? "+" : ""}{val}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={1}
                    value={val}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSave} className="pt-4 border-t border-slate-100 dark:border-slate-800 flex gap-2">
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Name this scenario to save..."
              className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save
            </button>
          </form>
          {savedNotice && (
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">{savedNotice}</p>
          )}
        </div>

        {/* Right: Projected KPIs + Chart + Uncertainty */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Projected Revenue</p>
              <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900 dark:text-white">
                {fmtVal(sim.projected.revenue)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {deltaPct(sim.projected.revenue, sim.baseline.revenue)} vs {fmtVal(sim.baseline.revenue)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                Range: {fmtVal(sim.projected.revenueLow)} – {fmtVal(sim.projected.revenueHigh)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Projected Net Profit</p>
              <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900 dark:text-white">
                {fmtVal(sim.projected.profit)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {deltaPct(sim.projected.profit, sim.baseline.profit)} vs {fmtVal(sim.baseline.profit)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                Range: {fmtVal(sim.projected.profitLow)} – {fmtVal(sim.projected.profitHigh)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{sim.baseline.efficiencyLabel}</p>
              <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900 dark:text-white">
                {sim.hasCostColumn
                  ? `${sim.projected.efficiency.toFixed(2)}x`
                  : formatSmartMetric(sim.projected.efficiency, sim.revenueCol, currency)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                Baseline:{" "}
                {sim.hasCostColumn
                  ? `${sim.baseline.efficiency.toFixed(2)}x`
                  : formatSmartMetric(sim.baseline.efficiency, sim.revenueCol, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Uncertainty: ±{sim.uncertaintyPct}%
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white mb-2">
              Baseline vs Hypothetical Scenario
            </h3>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="metric" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickFormatter={(v) => fmtVal(Number(v))}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => fmtVal(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Baseline" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Projected" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">Assumptions & Uncertainty</p>
            <p className="text-[11px] text-amber-700 dark:text-amber-400">{sim.uncertaintyNote}</p>
            <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
              {sim.assumptions.map((a, i) => (
                <li key={i}>• {a}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Saved Scenarios Comparison Table */}
      {dsScenarios.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Saved Scenarios Comparison ({dsScenarios.length})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Compare saved hypothetical plans side by side
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Scenario</th>
                  <th className="py-2.5 px-2 font-medium">Adjustments</th>
                  <th className="py-2.5 px-2 font-medium text-right">Proj. Revenue</th>
                  <th className="py-2.5 px-2 font-medium text-right">Low–High Range</th>
                  <th className="py-2.5 px-2 font-medium text-right">Proj. Profit</th>
                  <th className="py-2.5 px-2 font-medium text-right">Efficiency</th>
                  <th className="py-2.5 px-4 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dsScenarios.map((sc) => (
                  <tr key={sc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{sc.name}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Vol {sc.inputs.volumePct > 0 ? "+" : ""}{sc.inputs.volumePct}% · Price {sc.inputs.pricePct > 0 ? "+" : ""}{sc.inputs.pricePct}% · Spend {sc.inputs.spendPct > 0 ? "+" : ""}{sc.inputs.spendPct}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {fmtVal(sc.revenueProjected)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {fmtVal(sc.revenueLow)}–{fmtVal(sc.revenueHigh)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {fmtVal(sc.profitProjected)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {sc.efficiencyLabel.includes("ROAS")
                        ? `${sc.efficiencyProjected.toFixed(2)}x`
                        : fmtVal(sc.efficiencyProjected)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteScenario(sc.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete scenario ${sc.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
