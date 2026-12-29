import React, { useRef, useState } from "react";
import { Database, Download, FileSpreadsheet, RotateCcw, Trash2, Upload } from "lucide-react";
import { DatasetRecord, NavSection } from "../types/datapilot";
import Papa from "papaparse";

interface DatasetsViewProps {
  datasets: DatasetRecord[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onUploadFile: (file: File) => Promise<void>;
  onLoadSample: (type: "retail" | "marketing") => void;
  onDeleteDataset: (id: string) => void;
  onRestoreVersion: (datasetId: string, version: number) => void;
  onNavigate: (section: NavSection) => void;
}

export const DatasetsView: React.FC<DatasetsViewProps> = ({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onUploadFile,
  onLoadSample,
  onDeleteDataset,
  onRestoreVersion,
  onNavigate,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"current" | "raw">("current");

  const active = datasets.find((d) => d.id === activeDatasetId) || datasets[0];
  const currentVersionObj =
    active?.versions.find((v) => v.version === active.currentVersion) || active?.versions[0];
  const previewRows = previewMode === "raw" ? active?.rawRows || [] : currentVersionObj?.rows || [];
  const previewCols = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      await onUploadFile(files[0]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to parse uploaded file.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const exportCsv = (ds: DatasetRecord) => {
    const v = ds.versions.find((x) => x.version === ds.currentVersion) || ds.versions[0];
    const csv = Papa.unparse(v.rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ds.name.replace(/\s+/g, "_")}_v${ds.currentVersion}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = (ds: DatasetRecord) => {
    const v = ds.versions.find((x) => x.version === ds.currentVersion) || ds.versions[0];
    const blob = new Blob([JSON.stringify(v.rows, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ds.name.replace(/\s+/g, "_")}_v${ds.currentVersion}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
          Datasets & Lineage
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Upload CSV, Excel (XLSX), or JSON files. Original uploaded records remain immutable across every cleaning version.
        </p>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging
            ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/20"
            : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.xlsx,.xls,.json"
          onChange={(e) => void handleFiles(e.target.files)}
          className="hidden"
        />
        <Upload className="w-7 h-7 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          {uploading ? "Parsing and profiling dataset..." : "Drop CSV, Excel (XLSX), or JSON file here"}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Up to 15 MB · Automatically profiles column types, missingness, duplicates, outliers, and correlations
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            Choose File
          </button>
          <button
            type="button"
            onClick={() => onLoadSample("retail")}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Load Sample: Retail Sales
          </button>
          <button
            type="button"
            onClick={() => onLoadSample("marketing")}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Load Sample: Marketing Funnel
          </button>
        </div>
        {error && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
        )}
      </div>

      {/* Saved Datasets Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Workspace Datasets ({datasets.length})
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Stored locally in browser IndexedDB
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5 font-medium">Dataset</th>
                <th className="px-4 py-2.5 font-medium">Format</th>
                <th className="px-4 py-2.5 font-medium text-right">Rows</th>
                <th className="px-4 py-2.5 font-medium text-right">Cols</th>
                <th className="px-4 py-2.5 font-medium text-right">Version</th>
                <th className="px-4 py-2.5 font-medium text-right">Raw Quality</th>
                <th className="px-5 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {datasets.map((ds) => {
                const isAct = ds.id === active?.id;
                const vObj = ds.versions.find((v) => v.version === ds.currentVersion) || ds.versions[0];
                return (
                  <tr
                    key={ds.id}
                    className={
                      isAct
                        ? "bg-blue-50/40 dark:bg-blue-950/20"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/30"
                    }
                  >
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectDataset(ds.id)}
                        className="text-left font-medium text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                      >
                        {ds.name}
                        {isAct && (
                          <span className="ml-2 text-[11px] font-normal text-blue-600 dark:text-blue-400">
                            Active
                          </span>
                        )}
                      </button>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{ds.fileName}</p>
                    </td>
                    <td className="px-4 py-3 uppercase text-slate-600 dark:text-slate-300">
                      {ds.sourceType}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {vObj.rowCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {vObj.columnCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      v{ds.currentVersion}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {ds.rawProfile.quality.overallScore}/100
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => exportCsv(ds)}
                          title="Download cleaned CSV"
                          className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => exportJson(ds)}
                          title="Download cleaned JSON"
                          className="px-2 py-1 text-[11px] rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          JSON
                        </button>
                        {datasets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteDataset(ds.id)}
                            title="Remove dataset"
                            className="p-1.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950/50 text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Dataset Version History & Raw Preview */}
      {active && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Version Lineage
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("preprocessing")}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Open Studio
              </button>
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {[...active.versions].reverse().map((v) => {
                const isCur = v.version === active.currentVersion;
                return (
                  <div
                    key={v.version}
                    className={`p-3 rounded-lg border text-xs ${
                      isCur
                        ? "border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-blue-950/20"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        v{v.version} · {v.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {v.qualityScore}/100
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {v.rowCount.toLocaleString()} rows · {v.columnCount} cols · {v.note}
                    </p>
                    {!isCur && (
                      <button
                        type="button"
                        onClick={() => onRestoreVersion(active.id, v.version)}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore v{v.version}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Data Table Preview ({previewRows.length.toLocaleString()} rows)
              </h2>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewMode("current")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    previewMode === "current"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Cleaned (v{active.currentVersion})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("raw")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    previewMode === "raw"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Immutable Raw (v0)
                </button>
              </div>
            </div>
            <div className="overflow-auto max-h-72 rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="px-2.5 py-2 text-slate-400 font-medium">#</th>
                    {previewCols.map((c) => (
                      <th key={c} className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {previewRows.slice(0, 30).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="px-2.5 py-1.5 text-slate-400 font-mono tabular-nums">{idx + 1}</td>
                      {previewCols.map((c) => {
                        const val = row[c];
                        const empty = val === null || val === undefined || val === "";
                        return (
                          <td
                            key={c}
                            className={`px-3 py-1.5 whitespace-nowrap ${
                              empty
                                ? "text-amber-600 dark:text-amber-400 italic"
                                : typeof val === "number"
                                ? "font-mono tabular-nums text-right text-slate-900 dark:text-slate-100"
                                : "text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {empty ? "null" : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Future-Ready SQL / Cloud Connectors Architecture Note */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-slate-500 mt-0.5 shrink-0" />
          <div className="flex-1">
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Enterprise Database Connectors (Architecture Ready)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              DataPilot isolates ingestion behind a typed row-stream interface so PostgreSQL, MySQL, BigQuery, Snowflake, and MongoDB read-only connectors can plug directly into the same profiling and human-approved cleaning pipeline without changing downstream analytics modules.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                CSV / TSV (Active)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Excel XLSX (Active)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                JSON Arrays (Active)
              </span>
              <span>PostgreSQL / MySQL (Connector interface ready)</span>
              <span>MongoDB / Snowflake (Connector interface ready)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
