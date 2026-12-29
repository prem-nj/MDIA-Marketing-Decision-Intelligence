import React, { useEffect, useState } from "react";
import { Moon, Sun, Trash2 } from "lucide-react";
import { CurrencyCode, MdiaSettings } from "../../types/mdia";
import { getCurrencySymbol } from "../../lib/mdiaEngine";

interface MdiaSettingsDrawerProps {
  settings: MdiaSettings;
  onUpdateSettings: (patch: Partial<MdiaSettings>) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onResetWorkspace: () => Promise<void>;
}

export const MdiaSettingsDrawer: React.FC<MdiaSettingsDrawerProps> = ({
  settings,
  onUpdateSettings,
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

  const sym = getCurrencySymbol(settings.currency);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="text-xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Configure business targets, currency, opportunity thresholds, and weekly reporting
        </p>
      </div>

      {/* Store & Currency */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
          Store & Reporting Preferences
        </h2>
        <div className="space-y-1">
          <label className="text-[11px] text-slate-500 dark:text-slate-400">Brand / Store Name</label>
          <input
            type="text"
            value={settings.brandName}
            onChange={(e) => onUpdateSettings({ brandName: e.target.value })}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">Currency</label>
            <select
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="INR">INR (₹ Lakhs / Crores)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">Weekly Report Day</label>
            <select
              value={settings.reportDay}
              onChange={(e) =>
                onUpdateSettings({ reportDay: e.target.value as MdiaSettings["reportDay"] })
              }
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Sunday"] as const).map(
                (day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                )
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Marketing Performance Targets & Opportunity Thresholds */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div>
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
            Targets & Opportunity Thresholds
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Used to flag wasting campaigns, scaling opportunities, and CPA alerts
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">Target ROAS (x)</label>
            <input
              type="number"
              min={0.5}
              step={0.1}
              value={settings.targetRoas}
              onChange={(e) =>
                onUpdateSettings({ targetRoas: Math.max(0.5, Number(e.target.value) || 3) })
              }
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">Target MER (x)</label>
            <input
              type="number"
              min={0.5}
              step={0.1}
              value={settings.targetMer}
              onChange={(e) =>
                onUpdateSettings({ targetMer: Math.max(0.5, Number(e.target.value) || 4) })
              }
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">
              Target CPA Ceiling ({sym})
            </label>
            <input
              type="number"
              min={1}
              step={25}
              value={settings.targetCpa}
              onChange={(e) =>
                onUpdateSettings({ targetCpa: Math.max(1, Number(e.target.value) || 500) })
              }
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">
              Waste Alert Spend ({sym})
            </label>
            <input
              type="number"
              min={0}
              step={1000}
              value={settings.minWasteThreshold}
              onChange={(e) =>
                onUpdateSettings({ minWasteThreshold: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Theme */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">Appearance</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Light or dark interface mode
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {darkMode ? "Light Mode" : "Dark Mode"}
        </button>
      </div>

      {/* Server AI Status */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs flex items-center justify-between gap-2">
        <span className="text-slate-600 dark:text-slate-400">AI Analyst Service</span>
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
            ? "Configured"
            : "Local engine active"}
        </span>
      </div>

      {/* Reset Workspace */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">Reset Workspace</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Removes all uploaded files, experiments, and decisions
          </p>
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void onResetWorkspace();
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset All
          </button>
        )}
      </div>
    </div>
  );
};
