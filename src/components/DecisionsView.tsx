import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { DatasetRecord, DecisionRecord } from "../types/datapilot";

interface DecisionsViewProps {
  dataset: DatasetRecord;
  decisions: DecisionRecord[];
  onAddDecision: (d: Omit<DecisionRecord, "id" | "createdAt" | "updatedAt">) => void;
  onUpdateDecision: (id: string, patch: Partial<DecisionRecord>) => void;
  onDeleteDecision: (id: string) => void;
}

export const DecisionsView: React.FC<DecisionsViewProps> = ({
  dataset,
  decisions,
  onAddDecision,
  onUpdateDecision,
  onDeleteDecision,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [owner, setOwner] = useState("");
  const [targetMetric, setTargetMetric] = useState("");
  const [baselineValue, setBaselineValue] = useState("");
  const [targetValue, setTargetValue] = useState("");
  const [dueDate, setDueDate] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddDecision({
      datasetId: dataset.id,
      title: title.trim(),
      description: description.trim(),
      owner: owner.trim() || "Unassigned",
      targetMetric: targetMetric.trim() || "Revenue",
      baselineValue: baselineValue.trim() || "—",
      targetValue: targetValue.trim() || "—",
      actualOutcome: "Pending measurement",
      status: "proposed",
      impactRating: "Pending",
      dueDate: dueDate || "",
    });
    setTitle("");
    setDescription("");
    setOwner("");
    setTargetMetric("");
    setBaselineValue("");
    setTargetValue("");
    setDueDate("");
    setShowForm(false);
  };

  const counts = {
    total: decisions.length,
    inProgress: decisions.filter((d) => d.status === "in_progress").length,
    completed: decisions.filter((d) => d.status === "completed").length,
    positive: decisions.filter((d) => d.impactRating === "Positive").length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {counts.total} tracked · {counts.inProgress} in progress · {counts.completed} completed · {counts.positive} positive outcomes
          </p>
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
            Decision Intelligence Tracker
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Log Decision
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            New Business Decision
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Decision title"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="Owner (e.g., VP Sales)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={targetMetric}
              onChange={(e) => setTargetMetric(e.target.value)}
              placeholder="Target KPI (e.g., North Region Revenue)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={baselineValue}
              onChange={(e) => setBaselineValue(e.target.value)}
              placeholder="Baseline value"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              placeholder="Target value"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Action plan and supporting rationale..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              Save Decision
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {decisions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No decisions tracked yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Log a decision above or click “Create Decision” on any insight to track execution and measured outcomes.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {decisions.map((d) => (
            <div
              key={d.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                    Owner: {d.owner} · Metric: {d.targetMetric} {d.dueDate ? `· Due ${d.dueDate}` : ""}
                  </p>
                  <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                    {d.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteDecision(d.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label="Delete decision"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {d.description && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{d.description}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Status</label>
                  <select
                    value={d.status}
                    onChange={(e) => onUpdateDecision(d.id, { status: e.target.value as DecisionRecord["status"] })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="proposed">Proposed</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Impact Rating</label>
                  <select
                    value={d.impactRating}
                    onChange={(e) => onUpdateDecision(d.id, { impactRating: e.target.value as DecisionRecord["impactRating"] })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Positive">Positive</option>
                    <option value="Neutral">Neutral</option>
                    <option value="Negative">Negative</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Baseline → Target</label>
                  <p className="py-1.5 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {d.baselineValue} → {d.targetValue}
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Actual Outcome</label>
                  <input
                    type="text"
                    value={d.actualOutcome}
                    onChange={(e) => onUpdateDecision(d.id, { actualOutcome: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
