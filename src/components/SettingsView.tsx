import React, { useEffect, useState } from "react";
import { Moon, Sun, Trash2 } from "lucide-react";

interface SettingsViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onResetWorkspace: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  darkMode,
  onToggleDarkMode,
  onResetWorkspace,
}) => {
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setAiReady(Boolean(d.aiConfigured)))
      .catch(() => setAiReady(false));
  }, []);

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
          Workspace Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Configure appearance, review server connectivity, and manage local workspace storage.
        </p>
      </div>

      {/* Appearance */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Interface Theme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between light and dark color schemes across all tables and visualizations.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {darkMode ? "Switch to Light" : "Switch to Dark"}
        </button>
      </div>

      {/* Server AI & Architecture */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
          Analytical Intelligence & Vercel Deployment
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          All AI planning, explanation, insight synthesis, and presentation narrative calls execute securely on server-side API routes (<code className="font-mono text-[11px]">/api/ai/*</code>). Natural language queries never execute arbitrary SQL or Python code—only schema-validated JSON query plans.
        </p>
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-400">Server-side AI service</span>
          <span
            className={
              aiReady === true
                ? "font-medium text-emerald-700 dark:text-emerald-400"
                : aiReady === false
                ? "font-medium text-amber-700 dark:text-amber-400"
                : "text-slate-400"
            }
          >
            {aiReady === null
              ? "Checking..."
              : aiReady
              ? "Configured on server"
              : "Using deterministic local engine (set GEMINI_API_KEY on server)"}
          </span>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <p className="font-medium text-slate-700 dark:text-slate-200">Deploying to Vercel</p>
          <p>
            This project includes <code className="font-mono text-[11px]">vercel.json</code> and serverless handlers in <code className="font-mono text-[11px]">/api/</code>. Push to GitHub, import into Vercel, add <code className="font-mono text-[11px]">GEMINI_API_KEY</code> in Project Environment Variables, and deploy with build command <code className="font-mono text-[11px]">npm run build</code>.
          </p>
        </div>
      </div>

      {/* Reset Local Workspace */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Reset Local Workspace
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Clears locally stored datasets, approvals, chats, charts, decisions, and restores the starter sample datasets.
          </p>
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void onResetWorkspace();
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset Data
          </button>
        )}
      </div>
    </div>
  );
};
