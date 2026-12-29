import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Copy,
  FileWarning,
  Fingerprint,
  MessageSquareText,
  Moon,
  Presentation,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  TrendingUp,
  Type,
  Upload,
  X,
} from "lucide-react";
import {
  AnalystMessage,
  AuditLogEntry,
  CleaningMethod,
  DataRow,
  DatasetRecord,
  DecisionRecord,
  ExportHistoryItem,
  InsightItem,
  SavedChart,
} from "./types/datapilot";
import {
  DEFAULT_MDIA_SETTINGS,
  MarketingDecision,
  MarketingExperiment,
  MarketingOpportunity,
  MarketingSourceType,
  MdiaSettings,
  SOURCE_META,
  UploadedSourceMeta,
} from "./types/mdia";
import {
  createMarketingFunnelSampleRows,
  createRetailSalesSampleRows,
} from "./lib/sampleDatasets";
import { parseUploadedFile, profileDataset } from "./lib/dataEngine";
import {
  applyCleaningOperation,
  generateCleaningProposals,
} from "./lib/preprocessingEngine";
import { buildLocalStatisticalInsights } from "./lib/insightsEngine";
import {
  computeMarketingSummary,
  createDemoMarketingFiles,
  detectMarketingSource,
  evaluateExperiment,
  formatMoney,
  generateMarketingOpportunities,
  normalizeAdRows,
  normalizeGa4Rows,
  normalizeOrderRows,
} from "./lib/mdiaEngine";
import { SavedScenarioRecord } from "./lib/intelligenceEngine";
import {
  clearWorkspaceStorage,
  loadWorkspaceValue,
  saveWorkspaceValue,
} from "./lib/storage";
import { CleaningSheet } from "./components/CleaningSheet";
import { LiveAnalyticsSheet } from "./components/LiveAnalyticsSheet";
import { AnalystView } from "./components/AnalystView";
import { DecisionsDeckSheet } from "./components/DecisionsDeckSheet";
import { MarketingHubSheet, MarketingSubTab } from "./components/mdia/MarketingHubSheet";
import { MdiaSettingsDrawer } from "./components/mdia/MdiaSettingsDrawer";

type SheetId = "cleaning" | "analytics" | "marketing" | "analyst" | "deck";

const SHEETS: Array<{
  id: SheetId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "cleaning", label: "Data Health & Cleaning", icon: ShieldCheck },
  { id: "analytics", label: "Live Analytics", icon: BarChart3 },
  { id: "marketing", label: "Marketing", icon: TrendingUp },
  { id: "analyst", label: "AI Analyst", icon: MessageSquareText },
  { id: "deck", label: "Decisions & Deck", icon: Presentation },
];

const ALL_SOURCES: MarketingSourceType[] = ["google_ads", "meta_ads", "ga4", "orders"];

function buildDatasetRecord(
  name: string,
  fileName: string,
  sourceType: DatasetRecord["sourceType"],
  rawRows: DataRow[],
  isSample = false
): DatasetRecord {
  const rawProfile = profileDataset(rawRows);
  const proposals = generateCleaningProposals(rawRows, rawProfile);
  const id = `ds_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  return {
    id,
    name,
    fileName,
    sourceType,
    uploadedAt: now,
    isSample,
    rawRows,
    rawProfile,
    currentVersion: 0,
    versions: [
      {
        version: 0,
        label: "Raw Upload",
        timestamp: now,
        rowCount: rawRows.length,
        columnCount: rawProfile.columnCount,
        qualityScore: rawProfile.quality.overallScore,
        note: "Immutable original uploaded dataset.",
        rows: rawRows,
      },
    ],
    proposals,
    auditLog: [],
  };
}

function getDatasetRows(ds: DatasetRecord): DataRow[] {
  const v = ds.versions.find((x) => x.version === ds.currentVersion);
  return v ? v.rows : ds.rawRows;
}

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [activeSheet, setActiveSheet] = useState<SheetId>("cleaning");
  const [marketingInitialSubTab, setMarketingInitialSubTab] = useState<MarketingSubTab>("today");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [dragOverlay, setDragOverlay] = useState(false);

  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string>("");
  const [messagesByDataset, setMessagesByDataset] = useState<Record<string, AnalystMessage[]>>({});
  const [savedCharts, setSavedCharts] = useState<SavedChart[]>([]);
  const [insightsByDataset, setInsightsByDataset] = useState<Record<string, InsightItem[]>>({});
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [exportsHistory, setExportsHistory] = useState<ExportHistoryItem[]>([]);

  // MDIA Marketing Intelligence state layered cleanly into DataPilot
  const [settings, setSettings] = useState<MdiaSettings>(DEFAULT_MDIA_SETTINGS);
  const [sourceMetas, setSourceMetas] = useState<Record<string, UploadedSourceMeta>>({});
  const [oppStatuses, setOppStatuses] = useState<Record<string, MarketingOpportunity["status"]>>({});
  const [experiments, setExperiments] = useState<MarketingExperiment[]>([]);
  const [marketingDecisions, setMarketingDecisions] = useState<MarketingDecision[]>([]);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioRecord[]>([]);

  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add("dark");
    else root.classList.remove("dark");
  }, [darkMode]);

  const clearAllDatasets = useCallback(() => {
    setDatasets([]);
    setActiveDatasetId("");
    setInsightsByDataset({});
    setMessagesByDataset({});
    setSavedCharts([]);
    setDecisions([]);
    setExportsHistory([]);
    setSourceMetas({});
    setOppStatuses({});
    setExperiments([]);
    setMarketingDecisions([]);
    setSavedScenarios([]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const [
        savedTheme,
        savedSettings,
        savedDs,
        savedActive,
        savedMsgs,
        savedC,
        savedIns,
        savedDec,
        savedExp,
        savedMetas,
        savedOppSt,
        savedMExperiments,
        savedMDec,
        savedScen,
      ] = await Promise.all([
        loadWorkspaceValue<boolean>("theme_dark"),
        loadWorkspaceValue<MdiaSettings>("mdia_settings"),
        loadWorkspaceValue<DatasetRecord[]>("datasets"),
        loadWorkspaceValue<string>("active_dataset_id"),
        loadWorkspaceValue<Record<string, AnalystMessage[]>>("messages"),
        loadWorkspaceValue<SavedChart[]>("charts"),
        loadWorkspaceValue<Record<string, InsightItem[]>>("insights"),
        loadWorkspaceValue<DecisionRecord[]>("decisions"),
        loadWorkspaceValue<ExportHistoryItem[]>("exports"),
        loadWorkspaceValue<Record<string, UploadedSourceMeta>>("mdia_source_metas"),
        loadWorkspaceValue<Record<string, MarketingOpportunity["status"]>>("mdia_opp_status"),
        loadWorkspaceValue<MarketingExperiment[]>("mdia_experiments"),
        loadWorkspaceValue<MarketingDecision[]>("mdia_decisions"),
        loadWorkspaceValue<SavedScenarioRecord[]>("saved_scenarios"),
      ]);

      if (cancelled) return;
      if (typeof savedTheme === "boolean") setDarkMode(savedTheme);
      if (savedSettings) setSettings({ ...DEFAULT_MDIA_SETTINGS, ...savedSettings });

      if (savedDs && savedDs.length > 0) {
        setDatasets(savedDs);
        setActiveDatasetId(
          savedActive && savedDs.some((d) => d.id === savedActive)
            ? savedActive
            : savedDs[0].id
        );
        const nextMetas: Record<string, UploadedSourceMeta> = { ...(savedMetas || {}) };
        for (const ds of savedDs) {
          if (!nextMetas[ds.id]) {
            const headers = ds.rawRows.length > 0 ? Object.keys(ds.rawRows[0]) : [];
            const det = detectMarketingSource(headers, ds.fileName);
            nextMetas[ds.id] = {
              datasetId: ds.id,
              sourceType: det.sourceType,
              detectionConfidence: det.confidence,
              matchedColumns: det.matchedColumns,
              detectionReason: det.reason,
              uploadedAt: ds.uploadedAt,
              fileName: ds.fileName,
              rowCount: ds.rawRows.length,
            };
          }
        }
        setSourceMetas(nextMetas);
        if (savedMsgs) setMessagesByDataset(savedMsgs);
        if (savedC) setSavedCharts(savedC);
        if (savedIns) setInsightsByDataset(savedIns);
        if (savedDec) setDecisions(savedDec);
        if (savedExp) setExportsHistory(savedExp);
        if (savedOppSt) setOppStatuses(savedOppSt);
        if (savedMExperiments) setExperiments(savedMExperiments);
        if (savedMDec) setMarketingDecisions(savedMDec);
        if (savedScen) setSavedScenarios(savedScen);
      } else {
        clearAllDatasets();
      }
      setHydrated(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [clearAllDatasets]);

  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceValue("theme_dark", darkMode);
  }, [hydrated, darkMode]);

  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceValue("mdia_settings", settings);
  }, [hydrated, settings]);

  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceValue("datasets", datasets);
    void saveWorkspaceValue("active_dataset_id", activeDatasetId);
    void saveWorkspaceValue("mdia_source_metas", sourceMetas);
  }, [hydrated, datasets, activeDatasetId, sourceMetas]);

  useEffect(() => {
    if (!hydrated) return;
    void saveWorkspaceValue("messages", messagesByDataset);
    void saveWorkspaceValue("charts", savedCharts);
    void saveWorkspaceValue("insights", insightsByDataset);
    void saveWorkspaceValue("decisions", decisions);
    void saveWorkspaceValue("exports", exportsHistory);
    void saveWorkspaceValue("mdia_opp_status", oppStatuses);
    void saveWorkspaceValue("mdia_experiments", experiments);
    void saveWorkspaceValue("mdia_decisions", marketingDecisions);
    void saveWorkspaceValue("saved_scenarios", savedScenarios);
  }, [
    hydrated,
    messagesByDataset,
    savedCharts,
    insightsByDataset,
    decisions,
    exportsHistory,
    oppStatuses,
    experiments,
    marketingDecisions,
    savedScenarios,
  ]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) || datasets[0] || null,
    [datasets, activeDatasetId]
  );

  const activeRows = useMemo(
    () => (activeDataset ? getDatasetRows(activeDataset) : []),
    [activeDataset]
  );

  const activeProfile = useMemo(() => profileDataset(activeRows), [activeRows]);

  const activeInsights = useMemo(() => {
    if (!activeDataset) return [];
    return (
      insightsByDataset[activeDataset.id] ||
      buildLocalStatisticalInsights(
        activeDataset.id,
        activeRows,
        activeProfile,
        activeDataset.rawProfile
      )
    );
  }, [activeDataset, activeRows, activeProfile, insightsByDataset]);

  const pendingApprovals = useMemo(
    () => (activeDataset ? activeDataset.proposals.filter((p) => p.status === "pending").length : 0),
    [activeDataset]
  );

  // Unified MDIA cross-source model built from all uploaded datasets
  const normalizedMarketingData = useMemo(() => {
    const googleAds: ReturnType<typeof normalizeAdRows> = [];
    const metaAds: ReturnType<typeof normalizeAdRows> = [];
    const ga4: ReturnType<typeof normalizeGa4Rows> = [];
    const orders: ReturnType<typeof normalizeOrderRows> = [];

    for (const ds of datasets) {
      const meta = sourceMetas[ds.id];
      const rows = getDatasetRows(ds);
      const src: MarketingSourceType = meta?.sourceType || "google_ads";
      if (src === "google_ads") googleAds.push(...normalizeAdRows(rows, "Google Ads"));
      else if (src === "meta_ads") metaAds.push(...normalizeAdRows(rows, "Meta Ads"));
      else if (src === "ga4") ga4.push(...normalizeGa4Rows(rows));
      else if (src === "orders") orders.push(...normalizeOrderRows(rows));
    }
    return { googleAds, metaAds, ga4, orders };
  }, [datasets, sourceMetas]);

  const marketingSummary = useMemo(
    () => computeMarketingSummary(normalizedMarketingData, settings),
    [normalizedMarketingData, settings]
  );

  const marketingOpportunities = useMemo(() => {
    return generateMarketingOpportunities(marketingSummary, settings).map((o) => ({
      ...o,
      status: oppStatuses[o.id] || "open",
    }));
  }, [marketingSummary, settings, oppStatuses]);

  const openOppCount = useMemo(
    () => marketingOpportunities.filter((o) => o.status === "open").length,
    [marketingOpportunities]
  );

  const registerSourceMeta = (rec: DatasetRecord, forcedSource?: MarketingSourceType) => {
    const headers = rec.rawRows.length > 0 ? Object.keys(rec.rawRows[0]) : [];
    const det = detectMarketingSource(headers, rec.fileName);
    const resolved = forcedSource || det.sourceType;
    setSourceMetas((prev) => ({
      ...prev,
      [rec.id]: {
        datasetId: rec.id,
        sourceType: resolved,
        detectionConfidence: forcedSource ? "High" : det.confidence,
        matchedColumns: det.matchedColumns,
        detectionReason: forcedSource
          ? `Assigned to ${SOURCE_META[forcedSource].label}.`
          : det.reason,
        uploadedAt: rec.uploadedAt,
        fileName: rec.fileName,
        rowCount: rec.rawRows.length,
      },
    }));
    return { resolved, det };
  };

  const handleUploadFile = async (file: File, forcedSource?: MarketingSourceType) => {
    setUploadError(null);
    try {
      const { rows, sourceType } = await parseUploadedFile(file);
      const cleanName = file.name.replace(/\.(csv|tsv|xlsx|xls|json)$/i, "").replace(/[_-]+/g, " ");
      const rec = buildDatasetRecord(cleanName, file.name, sourceType, rows, false);
      const ins = buildLocalStatisticalInsights(rec.id, rec.rawRows, rec.rawProfile, rec.rawProfile);
      const { resolved } = registerSourceMeta(rec, forcedSource);
      setDatasets((prev) => [rec, ...prev]);
      setActiveDatasetId(rec.id);
      setInsightsByDataset((prev) => ({ ...prev, [rec.id]: ins }));
      setUploadNotice(`Uploaded "${file.name}" · Auto-matched as ${SOURCE_META[resolved].label}`);
      setTimeout(() => setUploadNotice(null), 4000);
      setActiveSheet("cleaning");
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Could not parse uploaded file.");
    }
  };

  const handleUploadMultiple = async (files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      await handleUploadFile(f);
    }
  };

  const handleLoadSample = (type: "retail" | "marketing") => {
    const rec =
      type === "retail"
        ? buildDatasetRecord(
            "Retail Sales & Operations",
            "retail_sales_2025_2026_raw.csv",
            "sample",
            createRetailSalesSampleRows(),
            true
          )
        : buildDatasetRecord(
            "SaaS Marketing Funnel",
            "marketing_funnel_raw.csv",
            "sample",
            createMarketingFunnelSampleRows(),
            true
          );
    const ins = buildLocalStatisticalInsights(rec.id, rec.rawRows, rec.rawProfile, rec.rawProfile);
    registerSourceMeta(rec, type === "marketing" ? "ga4" : "orders");
    setDatasets((prev) => [rec, ...prev]);
    setActiveDatasetId(rec.id);
    setInsightsByDataset((prev) => ({ ...prev, [rec.id]: ins }));
    setActiveSheet("cleaning");
  };

  const handleLoadMarketingDemoBundle = () => {
    const demoFiles = createDemoMarketingFiles();
    const newRecs: DatasetRecord[] = [];
    const newIns: Record<string, InsightItem[]> = {};
    const newMetas: Record<string, UploadedSourceMeta> = {};

    for (const df of demoFiles) {
      const rec = buildDatasetRecord(df.name, df.fileName, "sample", df.rows, true);
      const headers = df.rows.length > 0 ? Object.keys(df.rows[0]) : [];
      const det = detectMarketingSource(headers, df.fileName);
      newRecs.push(rec);
      newIns[rec.id] = buildLocalStatisticalInsights(rec.id, rec.rawRows, rec.rawProfile, rec.rawProfile);
      newMetas[rec.id] = {
        datasetId: rec.id,
        sourceType: df.sourceType,
        detectionConfidence: "High",
        matchedColumns: det.matchedColumns,
        detectionReason: det.reason,
        uploadedAt: rec.uploadedAt,
        fileName: df.fileName,
        rowCount: df.rows.length,
      };
    }

    setDatasets((prev) => [...newRecs, ...prev]);
    setInsightsByDataset((prev) => ({ ...prev, ...newIns }));
    setSourceMetas((prev) => ({ ...prev, ...newMetas }));
    setActiveDatasetId(newRecs[0].id);
    setOppStatuses({});
    setMarketingInitialSubTab("today");
    setActiveSheet("marketing");
    setUploadNotice("Loaded 4 demo marketing exports (Google Ads, Meta Ads, GA4, Store Orders).");
    setTimeout(() => setUploadNotice(null), 4000);
  };

  const handleApproveProposal = (
    datasetId: string,
    proposalId: string,
    modifiedMethod?: CleaningMethod
  ) => {
    setDatasets((prev) =>
      prev.map((ds) => {
        if (ds.id !== datasetId) return ds;
        const prop = ds.proposals.find((p) => p.id === proposalId);
        if (!prop || prop.status !== "pending") return ds;
        const chosen = modifiedMethod ? { ...prop, selectedMethod: modifiedMethod } : prop;
        const curVersionObj =
          ds.versions.find((v) => v.version === ds.currentVersion) ||
          ds.versions[ds.versions.length - 1];
        const { rows: nextRows, affectedRows, summary } = applyCleaningOperation(
          curVersionObj.rows,
          chosen
        );
        const nextProfile = profileDataset(nextRows);
        const nextVerNum = Math.max(...ds.versions.map((v) => v.version)) + 1;
        const now = new Date().toISOString();
        const audit: AuditLogEntry = {
          id: `aud_${Date.now()}`,
          datasetId: ds.id,
          datasetVersion: nextVerNum,
          operationId: prop.id,
          category: prop.category,
          column: prop.column,
          operationLabel: chosen.selectedMethod,
          affectedRows,
          approvalType: modifiedMethod ? "modified_approve" : "manual_approve",
          timestamp: now,
          summary,
          recoverableVersion: ds.currentVersion,
        };
        return {
          ...ds,
          currentVersion: nextVerNum,
          versions: [
            ...ds.versions,
            {
              version: nextVerNum,
              label: prop.issueTitle.slice(0, 26),
              timestamp: now,
              rowCount: nextRows.length,
              columnCount: nextProfile.columnCount,
              qualityScore: nextProfile.quality.overallScore,
              note: summary,
              rows: nextRows,
            },
          ],
          proposals: ds.proposals.map((p) =>
            p.id === proposalId
              ? { ...chosen, status: "approved" as const, appliedAt: now, versionApplied: nextVerNum }
              : p
          ),
          auditLog: [...ds.auditLog, audit],
        };
      })
    );
  };

  const handleRejectProposal = (datasetId: string, proposalId: string) => {
    setDatasets((prev) =>
      prev.map((ds) => {
        if (ds.id !== datasetId) return ds;
        const prop = ds.proposals.find((p) => p.id === proposalId);
        if (!prop || prop.status !== "pending") return ds;
        const now = new Date().toISOString();
        return {
          ...ds,
          proposals: ds.proposals.map((p) =>
            p.id === proposalId ? { ...p, status: "rejected" as const } : p
          ),
          auditLog: [
            ...ds.auditLog,
            {
              id: `aud_${Date.now()}`,
              datasetId: ds.id,
              datasetVersion: ds.currentVersion,
              operationId: prop.id,
              category: prop.category,
              column: prop.column,
              operationLabel: "Rejected",
              affectedRows: 0,
              approvalType: "rejected",
              timestamp: now,
              summary: `Rejected proposed ${prop.selectedMethod} on "${prop.column}".`,
              recoverableVersion: ds.currentVersion,
            },
          ],
        };
      })
    );
  };

  const handleApproveSafeBatch = (datasetId: string) => {
    setDatasets((prev) =>
      prev.map((ds) => {
        if (ds.id !== datasetId) return ds;
        const safeOps = ds.proposals.filter((p) => p.status === "pending" && p.safeForBatch);
        if (safeOps.length === 0) return ds;
        const curVersionObj =
          ds.versions.find((v) => v.version === ds.currentVersion) ||
          ds.versions[ds.versions.length - 1];
        let rows = curVersionObj.rows;
        const now = new Date().toISOString();
        const nextVerNum = Math.max(...ds.versions.map((v) => v.version)) + 1;
        const summaries: string[] = [];
        const newAudits: AuditLogEntry[] = [];
        const appliedIds = new Set<string>();

        safeOps.forEach((op) => {
          const res = applyCleaningOperation(rows, op);
          rows = res.rows;
          summaries.push(res.summary);
          appliedIds.add(op.id);
          newAudits.push({
            id: `aud_${Date.now()}_${op.id}`,
            datasetId: ds.id,
            datasetVersion: nextVerNum,
            operationId: op.id,
            category: op.category,
            column: op.column,
            operationLabel: op.selectedMethod,
            affectedRows: res.affectedRows,
            approvalType: "batch_approve",
            timestamp: now,
            summary: res.summary,
            recoverableVersion: ds.currentVersion,
          });
        });

        const nextProfile = profileDataset(rows);
        return {
          ...ds,
          currentVersion: nextVerNum,
          versions: [
            ...ds.versions,
            {
              version: nextVerNum,
              label: `Safe Batch (${safeOps.length} ops)`,
              timestamp: now,
              rowCount: rows.length,
              columnCount: nextProfile.columnCount,
              qualityScore: nextProfile.quality.overallScore,
              note: summaries.slice(0, 2).join(" "),
              rows,
            },
          ],
          proposals: ds.proposals.map((p) =>
            appliedIds.has(p.id)
              ? { ...p, status: "approved" as const, appliedAt: now, versionApplied: nextVerNum }
              : p
          ),
          auditLog: [...ds.auditLog, ...newAudits],
        };
      })
    );
  };

  const handleRestoreVersion = (datasetId: string, version: number) => {
    setDatasets((prev) =>
      prev.map((ds) => {
        if (ds.id !== datasetId) return ds;
        const target = ds.versions.find((v) => v.version === version);
        if (!target) return ds;
        return {
          ...ds,
          currentVersion: version,
          auditLog: [
            ...ds.auditLog,
            {
              id: `aud_${Date.now()}`,
              datasetId: ds.id,
              datasetVersion: version,
              operationId: "RESTORE",
              category: "missing_values",
              column: "Dataset",
              operationLabel: `Restored v${version}`,
              affectedRows: target.rowCount,
              approvalType: "restored",
              timestamp: new Date().toISOString(),
              summary: `Restored dataset snapshot to v${version} (${target.label}).`,
              recoverableVersion: ds.currentVersion,
            },
          ],
        };
      })
    );
  };

  const handleAddMessages = (msgs: AnalystMessage[]) => {
    if (!activeDataset) return;
    setMessagesByDataset((prev) => ({
      ...prev,
      [activeDataset.id]: [...(prev[activeDataset.id] || []), ...msgs],
    }));
  };

  const handleUpdateMessage = (id: string, patch: Partial<AnalystMessage>) => {
    if (!activeDataset) return;
    setMessagesByDataset((prev) => ({
      ...prev,
      [activeDataset.id]: (prev[activeDataset.id] || []).map((m) =>
        m.id === id ? { ...m, ...patch } : m
      ),
    }));
  };

  const handleSaveChart = (chart: Omit<SavedChart, "id" | "createdAt">) => {
    setSavedCharts((prev) => [
      {
        ...chart,
        id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleCreateDecisionFromInsight = (insight: InsightItem) => {
    if (!activeDataset) return;
    const now = new Date().toISOString();
    setDecisions((prev) => [
      {
        id: `dec_${Date.now()}`,
        datasetId: activeDataset.id,
        insightId: insight.id,
        title: insight.title,
        description: `${insight.finding} Action: ${insight.recommendedAction}`,
        owner: "Unassigned",
        targetMetric: activeProfile.potentialTargetColumn || "Primary KPI",
        baselineValue: "Current baseline",
        targetValue: "Define target",
        actualOutcome: "Pending",
        status: "proposed",
        impactRating: "Pending",
        dueDate: "",
        createdAt: now,
        updatedAt: now,
      },
      ...prev,
    ]);
    setActiveSheet("deck");
  };

  const handleCreateExperimentFromOpp = (opp: MarketingOpportunity) => {
    const now = new Date().toISOString();
    const exp: MarketingExperiment = {
      id: `exp_${Date.now()}`,
      opportunityId: opp.id,
      title: `Test: ${opp.title}`,
      hypothesis: opp.recommendedAction,
      platform: opp.platform,
      campaign: opp.campaign,
      status: "running",
      variantAName: "Existing Setup (Control)",
      variantBName:
        opp.kind === "audience"
          ? "Refined Audience"
          : opp.kind === "scale"
          ? "+30% Scaled Budget"
          : "New Creative / Offer",
      variantASessions: 0,
      variantAConversions: 0,
      variantARevenue: 0,
      variantBSessions: 0,
      variantBConversions: 0,
      variantBRevenue: 0,
      startDate: now.slice(0, 10),
      endDate: "",
      createdAt: now,
      updatedAt: now,
    };
    setExperiments((prev) => [exp, ...prev]);
    setOppStatuses((prev) => ({ ...prev, [opp.id]: "testing" }));
  };

  const handleCreateDecisionFromOpp = (opp: MarketingOpportunity) => {
    const now = new Date().toISOString();
    const impactStr = `${opp.impactType === "savings" ? "Save " : "+"}${formatMoney(opp.estimatedImpact, settings.currency)}/wk`;
    const mDec: MarketingDecision = {
      id: `mdec_${Date.now()}`,
      opportunityId: opp.id,
      category:
        opp.kind === "waste"
          ? "pause_campaign"
          : opp.kind === "scale"
          ? "budget_increase"
          : opp.kind === "audience"
          ? "audience_change"
          : "bid_optimization",
      title: opp.title,
      rationale: opp.finding,
      owner: "Marketing Lead",
      platform: opp.platform,
      campaign: opp.campaign,
      expectedImpact: impactStr,
      actualOutcome: "",
      status: "proposed",
      impactRating: "Pending",
      decidedAt: now,
      updatedAt: now,
    };
    setMarketingDecisions((prev) => [mDec, ...prev]);
    // Also mirror into Decisions & Deck so it appears in the main tracker & PPTX decks
    if (activeDataset) {
      setDecisions((prev) => [
        {
          id: mDec.id,
          datasetId: activeDataset.id,
          title: mDec.title,
          description: `${opp.finding} Action: ${opp.recommendedAction}`,
          owner: mDec.owner,
          targetMetric: opp.platform,
          baselineValue: "Weekly baseline",
          targetValue: impactStr,
          actualOutcome: "Pending",
          status: "proposed",
          impactRating: "Pending",
          dueDate: "",
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
    }
    setOppStatuses((prev) => ({ ...prev, [opp.id]: "decided" }));
    setActiveSheet("deck");
  };

  const handlePromoteExperimentToDecision = (exp: MarketingExperiment) => {
    const ev = evaluateExperiment(exp);
    const now = new Date().toISOString();
    const title =
      ev.verdict === "winner_b"
        ? `Roll out ${exp.variantBName}`
        : ev.verdict === "winner_a"
        ? `Keep ${exp.variantAName}`
        : `Decision: ${exp.title}`;
    const outcomeText = `CVR A ${ev.cvrA.toFixed(2)}% vs B ${ev.cvrB.toFixed(2)}%`;
    const mDec: MarketingDecision = {
      id: `mdec_${Date.now()}`,
      experimentId: exp.id,
      category: "creative_refresh",
      title,
      rationale: ev.summary,
      owner: "Marketing Lead",
      platform: exp.platform,
      campaign: exp.campaign,
      expectedImpact: `Delta ${ev.revenueDelta >= 0 ? "+" : ""}${formatMoney(ev.revenueDelta, settings.currency)}`,
      actualOutcome: outcomeText,
      status: ev.verdict === "winner_b" || ev.verdict === "winner_a" ? "completed" : "in_progress",
      impactRating: ev.verdict === "winner_b" ? "Positive" : ev.verdict === "winner_a" ? "Neutral" : "Pending",
      decidedAt: now,
      updatedAt: now,
    };
    setMarketingDecisions((prev) => [mDec, ...prev]);
    if (activeDataset) {
      setDecisions((prev) => [
        {
          id: mDec.id,
          datasetId: activeDataset.id,
          title,
          description: ev.summary,
          owner: mDec.owner,
          targetMetric: exp.platform,
          baselineValue: `A: ${ev.cvrA.toFixed(2)}% CVR`,
          targetValue: `B: ${ev.cvrB.toFixed(2)}% CVR`,
          actualOutcome: outcomeText,
          status: mDec.status === "completed" ? "completed" : "in_progress",
          impactRating: mDec.impactRating,
          dueDate: "",
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
    }
    setActiveSheet("deck");
  };

  const handleDeleteDataset = (id: string) => {
    setDatasets((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDatasetId === id) {
        setActiveDatasetId(next[0]?.id || "");
      }
      return next;
    });
    setSourceMetas((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setMessagesByDataset((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setInsightsByDataset((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSavedCharts((prev) => prev.filter((c) => c.datasetId !== id));
    setDecisions((prev) => prev.filter((d) => d.datasetId !== id));
    setSavedScenarios((prev) => prev.filter((s) => s.datasetId !== id));
    setUploadError(null);
    setActiveSheet("cleaning");
  };

  const handleResetWorkspace = async () => {
    await clearWorkspaceStorage();
    clearAllDatasets();
    setSettings(DEFAULT_MDIA_SETTINGS);
    setSettingsOpen(false);
    setActiveSheet("cleaning");
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading MDIA workspace...
      </div>
    );
  }

  const activeSourceMeta = activeDataset ? sourceMetas[activeDataset.id] : undefined;

  return (
    <div
      className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverlay(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOverlay(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverlay(false);
        if (e.dataTransfer.files?.length) {
          void handleUploadMultiple(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept=".csv,.tsv,.xlsx,.xls,.json"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleUploadMultiple(e.target.files);
          }
          e.target.value = "";
        }}
      />

      {dragOverlay && (
        <div className="fixed inset-0 z-50 bg-blue-600/15 backdrop-blur-xs border-4 border-dashed border-blue-600 flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-slate-900 rounded-xl px-8 py-6 shadow-xl text-center">
            <Upload className="w-8 h-8 text-blue-600 mx-auto mb-2" />
            <p className="text-base font-display font-semibold text-slate-900 dark:text-white">
              Drop CSV, Excel (XLSX), or JSON to analyze
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Auto-detects Google Ads, Meta Ads, GA4, Store Orders & opens Data Health & Cleaning
            </p>
          </div>
        </div>
      )}

      {/* Restored DataPilot Single-Row Top Header + Sheet Tabs */}
      <header className="sticky top-0 z-30 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSheet("cleaning")}
            className="flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="text-blue-600 dark:text-blue-500 shrink-0" aria-hidden="true">
              <rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" />
              <path d="M7 15.5L10.5 11.5L13.5 13.8L17.5 8.5" stroke="white" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="17.5" cy="8.5" r="1.5" fill="white" />
            </svg>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
              MDIA
            </span>
          </button>

          {activeDataset && datasets.length > 0 && (
            <div className="hidden sm:flex items-center gap-1">
              <select
                value={activeDataset.id}
                onChange={(e) => setActiveDatasetId(e.target.value)}
                aria-label="Select dataset"
                className="max-w-[170px] truncate px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleDeleteDataset(activeDataset.id)}
                title="Remove active dataset"
                aria-label="Remove active dataset"
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Center BI Sheet Tabs */}
        {activeDataset && (
          <nav className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            {SHEETS.map((s) => {
              const Icon = s.icon;
              const active = activeSheet === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveSheet(s.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{s.label}</span>
                  {s.id === "cleaning" && pendingApprovals > 0 && (
                    <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 tabular-nums">
                      ({pendingApprovals})
                    </span>
                  )}
                  {s.id === "marketing" && openOppCount > 0 && (
                    <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400 tabular-nums">
                      ({openOppCount})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload Data</span>
          </button>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Open settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Sheet Switcher */}
      {activeDataset && (
        <div className="lg:hidden flex items-center gap-1 overflow-x-auto px-3 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          {SHEETS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveSheet(s.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeSheet === s.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Full-Width BI Sheet Viewport */}
      <main className="flex-1 w-full max-w-[1520px] mx-auto px-4 lg:px-6 py-5">
        {uploadError && (
          <div className="mb-4 px-4 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
            <span>{uploadError}</span>
            <button type="button" onClick={() => setUploadError(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {uploadNotice && (
          <div className="mb-4 px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
            <span>{uploadNotice}</span>
            <button type="button" onClick={() => setUploadNotice(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!activeDataset ? (
          <div className="max-w-3xl mx-auto py-12 space-y-8">
            <div className="text-center space-y-2.5">
              <h1 className="text-3xl font-display font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                Upload a dataset to inspect anomalies and analyze
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                No data is pre-loaded. Drop CSV, Excel (XLSX), or JSON files below — including Google Ads, Meta Ads, GA4, or Store Orders exports — to inspect anomalies, track ROAS/MER/CPA, discover opportunities, run A/B experiments, and export reports.
              </p>
            </div>

            <div
              onClick={() => uploadInputRef.current?.click()}
              className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center hover:border-blue-500 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-base font-display font-semibold text-slate-900 dark:text-white">
                Click to choose files or drag and drop anywhere
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Supports CSV, TSV, Excel (.xlsx / .xls), and JSON · Auto-matches Google Ads, Meta Ads, GA4 & Store Orders
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  uploadInputRef.current?.click();
                }}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Select Dataset File(s)
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                { icon: FileWarning, label: "Null & Missing Values", color: "text-amber-600 dark:text-amber-400" },
                { icon: Copy, label: "Duplicate Rows", color: "text-rose-600 dark:text-rose-400" },
                { icon: Fingerprint, label: "Duplicate IDs", color: "text-rose-600 dark:text-rose-400" },
                { icon: AlertTriangle, label: "Statistical Outliers", color: "text-indigo-600 dark:text-indigo-400" },
                { icon: SlidersHorizontal, label: "Format & Type Drift", color: "text-blue-600 dark:text-blue-400" },
                { icon: Type, label: "Spelling & Case Issues", color: "text-amber-600 dark:text-amber-400" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${item.color}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="text-center pt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <span>Want to test without a file?</span>
              <button
                type="button"
                onClick={() => handleLoadSample("retail")}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
              >
                Sample sales data
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleLoadSample("marketing")}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
              >
                Sample marketing funnel
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleLoadMarketingDemoBundle}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
              >
                4-source MDIA demo (Google, Meta, GA4, Orders)
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeSheet === "cleaning" && (
              <div className="space-y-3">
                {/* Compact Auto-Detected Marketing Source Bar */}
                {activeSourceMeta && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-900 dark:text-white">
                        Marketing Source Match:
                      </span>
                      <select
                        value={activeSourceMeta.sourceType}
                        onChange={(e) => {
                          const next = e.target.value as MarketingSourceType;
                          setSourceMetas((prev) => ({
                            ...prev,
                            [activeDataset.id]: {
                              ...activeSourceMeta,
                              sourceType: next,
                              detectionReason: `Manually assigned to ${SOURCE_META[next].label}.`,
                            },
                          }));
                        }}
                        aria-label="Marketing source mapping"
                        className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        {ALL_SOURCES.map((s) => (
                          <option key={s} value={s}>
                            {SOURCE_META[s].label}
                          </option>
                        ))}
                      </select>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {activeSourceMeta.detectionConfidence} confidence · {activeSourceMeta.detectionReason}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMarketingInitialSubTab("today");
                        setActiveSheet("marketing");
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Open Marketing Insights ({openOppCount} opportunities) →
                    </button>
                  </div>
                )}

                <CleaningSheet
                  key={activeDataset.id}
                  dataset={activeDataset}
                  profile={activeProfile}
                  rows={activeRows}
                  onApprove={(propId, method) => handleApproveProposal(activeDataset.id, propId, method)}
                  onReject={(propId) => handleRejectProposal(activeDataset.id, propId)}
                  onApproveSafeBatch={() => handleApproveSafeBatch(activeDataset.id)}
                  onRestoreVersion={handleRestoreVersion}
                  onUploadClick={() => uploadInputRef.current?.click()}
                  onLoadSample={handleLoadSample}
                  onDeleteDataset={handleDeleteDataset}
                  onGoToAnalytics={() => setActiveSheet("analytics")}
                />
              </div>
            )}

            {activeSheet === "analytics" && (
              <LiveAnalyticsSheet
                key={activeDataset.id}
                dataset={activeDataset}
                profile={activeProfile}
                rows={activeRows}
                insights={activeInsights}
                savedCharts={savedCharts}
                darkMode={darkMode}
                currency={settings.currency}
                savedScenarios={savedScenarios}
                onSaveScenario={(sc) =>
                  setSavedScenarios((prev) => [
                    { ...sc, id: `scen_${Date.now()}`, createdAt: new Date().toISOString() },
                    ...prev,
                  ])
                }
                onDeleteScenario={(id) =>
                  setSavedScenarios((prev) => prev.filter((s) => s.id !== id))
                }
                onSaveChart={handleSaveChart}
                onReplaceInsights={(items) =>
                  setInsightsByDataset((prev) => ({ ...prev, [activeDataset.id]: items }))
                }
                onCreateDecision={handleCreateDecisionFromInsight}
              />
            )}

            {activeSheet === "marketing" && (
              <MarketingHubSheet
                initialSubTab={marketingInitialSubTab}
                datasets={datasets}
                sourceMetas={sourceMetas}
                summary={marketingSummary}
                settings={settings}
                opportunities={marketingOpportunities}
                experiments={experiments}
                decisions={marketingDecisions}
                savedCharts={savedCharts}
                darkMode={darkMode}
                onUploadFile={(f, forced) => void handleUploadFile(f, forced)}
                onUploadClick={() => uploadInputRef.current?.click()}
                onChangeSourceType={(dsId, nextSource) =>
                  setSourceMetas((prev) => ({
                    ...prev,
                    [dsId]: {
                      ...(prev[dsId] || {
                        datasetId: dsId,
                        detectionConfidence: "High",
                        matchedColumns: [],
                        detectionReason: "Manually mapped",
                        uploadedAt: new Date().toISOString(),
                        fileName: "",
                        rowCount: 0,
                      }),
                      sourceType: nextSource,
                      detectionReason: `Manually assigned to ${SOURCE_META[nextSource].label}.`,
                    },
                  }))
                }
                onDeleteDataset={handleDeleteDataset}
                onInspectDataset={(dsId) => {
                  setActiveDatasetId(dsId);
                  setActiveSheet("cleaning");
                }}
                onLoadDemo={handleLoadMarketingDemoBundle}
                onCreateExperimentFromOpp={handleCreateExperimentFromOpp}
                onCreateDecisionFromOpp={handleCreateDecisionFromOpp}
                onDismissOpp={(id) => setOppStatuses((prev) => ({ ...prev, [id]: "dismissed" }))}
                onAddExperiment={(exp) => {
                  const now = new Date().toISOString();
                  setExperiments((prev) => [
                    { ...exp, id: `exp_${Date.now()}`, createdAt: now, updatedAt: now },
                    ...prev,
                  ]);
                }}
                onUpdateExperiment={(id, patch) =>
                  setExperiments((prev) =>
                    prev.map((e) =>
                      e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e
                    )
                  )
                }
                onDeleteExperiment={(id) =>
                  setExperiments((prev) => prev.filter((e) => e.id !== id))
                }
                onPromoteExperimentToDecision={handlePromoteExperimentToDecision}
                onGoToAnalyst={() => setActiveSheet("analyst")}
              />
            )}

            {activeSheet === "analyst" && (
              <AnalystView
                key={activeDataset.id}
                dataset={activeDataset}
                profile={activeProfile}
                messages={messagesByDataset[activeDataset.id] || []}
                darkMode={darkMode}
                onAddMessages={handleAddMessages}
                onUpdateMessage={handleUpdateMessage}
                onSaveChart={handleSaveChart}
              />
            )}

            {activeSheet === "deck" && (
              <DecisionsDeckSheet
                key={activeDataset.id}
                dataset={activeDataset}
                profile={activeProfile}
                rows={activeRows}
                charts={savedCharts}
                insights={activeInsights}
                decisions={decisions.filter((d) => d.datasetId === activeDataset.id)}
                exportsHistory={exportsHistory}
                onAddDecision={(d) => {
                  const now = new Date().toISOString();
                  setDecisions((prev) => [
                    { ...d, id: `dec_${Date.now()}`, createdAt: now, updatedAt: now },
                    ...prev,
                  ]);
                }}
                onUpdateDecision={(id, patch) => {
                  setDecisions((prev) =>
                    prev.map((d) =>
                      d.id === id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d
                    )
                  );
                  setMarketingDecisions((prev) =>
                    prev.map((d) =>
                      d.id === id
                        ? {
                            ...d,
                            status:
                              patch.status === "archived"
                                ? "reverted"
                                : (patch.status as MarketingDecision["status"]) || d.status,
                            impactRating: patch.impactRating || d.impactRating,
                            actualOutcome: patch.actualOutcome ?? d.actualOutcome,
                            updatedAt: new Date().toISOString(),
                          }
                        : d
                    )
                  );
                }}
                onDeleteDecision={(id) => {
                  setDecisions((prev) => prev.filter((d) => d.id !== id));
                  setMarketingDecisions((prev) => prev.filter((d) => d.id !== id));
                }}
                onRecordExport={(item) =>
                  setExportsHistory((prev) => [
                    ...prev,
                    { ...item, id: `exp_${Date.now()}`, createdAt: new Date().toISOString() },
                  ])
                }
              />
            )}
          </>
        )}
      </main>

      {/* Slide-Over Settings Drawer (Theme + AI Status + MDIA Marketing Targets + Reset) */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSettingsOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-slate-50 dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto p-6">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close settings"
            >
              <X className="w-5 h-5" />
            </button>
            <MdiaSettingsDrawer
              settings={settings}
              onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onResetWorkspace={handleResetWorkspace}
            />
          </div>
        </div>
      )}
    </div>
  );
}
