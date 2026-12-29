import React, { useMemo, useRef, useState } from "react";
import { BookmarkPlus, Presentation, Send } from "lucide-react";
import {
  AnalystMessage,
  ChartType,
  DatasetProfile,
  DatasetRecord,
  QueryPlan,
  QueryResult,
  SavedChart,
} from "../types/datapilot";
import { buildLocalQueryPlan, executeQueryPlan } from "../lib/queryEngine";
import { DynamicChart } from "./DynamicChart";

interface AnalystViewProps {
  dataset: DatasetRecord;
  profile: DatasetProfile;
  messages: AnalystMessage[];
  darkMode: boolean;
  onAddMessages: (msgs: AnalystMessage[]) => void;
  onUpdateMessage: (id: string, patch: Partial<AnalystMessage>) => void;
  onSaveChart: (chart: Omit<SavedChart, "id" | "createdAt">) => void;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 20000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export const AnalystView: React.FC<AnalystViewProps> = ({
  dataset,
  profile,
  messages,
  darkMode,
  onAddMessages,
  onUpdateMessage,
  onSaveChart,
}) => {
  const [input, setInput] = useState("");
  const [loadingStage, setLoadingStage] = useState<string | null>(null);
  const [selectedResultMsgId, setSelectedResultMsgId] = useState<string | null>(null);
  const [chartTypeOverride, setChartTypeOverride] = useState<ChartType | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loading = loadingStage !== null;

  const currentRows = useMemo(() => {
    const v = dataset.versions.find((x) => x.version === dataset.currentVersion);
    return v ? v.rows : dataset.rawRows;
  }, [dataset]);

  const suggestedQuestions = useMemo(() => {
    const num = profile.potentialTargetColumn || profile.numericColumns[0] || "value";
    const cat = profile.categoricalColumns[0];
    const cat2 = profile.categoricalColumns[1];
    const date = profile.dateColumns[0];
    return [
      `What is the total ${num}?`,
      cat ? `Which ${cat} generates the highest ${num}?` : `Show distribution of ${num}`,
      date ? `Show monthly ${num} trend` : `Identify anomalies in ${num}`,
      cat2 ? `Top 5 ${cat2} by ${num}` : `Show correlations with ${num}`,
      cat ? `Which ${cat} has the lowest ${num}?` : `What is the average ${num}?`,
      `Identify unusual patterns in ${num}`,
    ];
  }, [profile]);

  const activeResultMsg = useMemo(() => {
    if (selectedResultMsgId) {
      const found = messages.find((m) => m.id === selectedResultMsgId && m.result);
      if (found) return found;
    }
    return [...messages].reverse().find((m) => m.result) || null;
  }, [messages, selectedResultMsgId]);

  const activeChartType: ChartType =
    chartTypeOverride || activeResultMsg?.result?.plan.chartType || "bar";

  const scrollToBottom = () => {
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  const askQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || loading) return;

    const userMsg: AnalystMessage = {
      id: `m_u_${Date.now()}`,
      role: "user",
      text: q,
      timestamp: new Date().toISOString(),
    };

    // Show user's question immediately instead of waiting for API responses
    onAddMessages([userMsg]);
    setInput("");
    setChartTypeOverride(null);
    setLoadingStage("Understanding your question...");
    scrollToBottom();

    const assistantMsgId = `m_a_${Date.now() + 1}`;
    let fallbackReason: string | null = null;

    try {
      let plan: QueryPlan;
      let source: "gemini" | "local" = "gemini";

      // Step 1: Ask server-side Gemini planner for a validated JSON query plan
      try {
        const planRes = await fetchWithTimeout(
          "/api/ai/analyst",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question: q,
              datasetName: dataset.name,
              rowCount: profile.rowCount,
              columns: profile.columns.map((c) => ({
                name: c.name,
                type: c.type,
                uniqueCount: c.uniqueCount,
                missingCount: c.missingCount,
                sampleValues: c.sampleValues,
                min: c.min,
                max: c.max,
                mean: c.mean,
              })),
              history: messages.slice(-6).map((m) => ({
                role: m.role,
                text: m.text,
              })),
            }),
          },
          20000
        );

        if (planRes.ok) {
          const data = await planRes.json();
          if (data?.plan && typeof data.plan === "object") {
            plan = data.plan as QueryPlan;
          } else {
            source = "local";
            fallbackReason = "Server returned an incomplete query plan.";
            plan = buildLocalQueryPlan(q, profile);
          }
        } else {
          const errData = await planRes.json().catch(() => ({}));
          source = "local";
          fallbackReason = errData.error || `Server returned HTTP ${planRes.status}`;
          plan = buildLocalQueryPlan(q, profile);
        }
      } catch (e) {
        source = "local";
        fallbackReason =
          e instanceof Error && e.name === "AbortError"
            ? "AI planner took too long; used instant local planner."
            : "AI planner unreachable; used instant local planner.";
        plan = buildLocalQueryPlan(q, profile);
      }

      // If AI picked limit=1 on a ranking bar chart, expand to show comparison context (up to 10)
      const adjustedPlan: QueryPlan =
        plan.chartType === "bar" && plan.limit === 1
          ? { ...plan, limit: 8 }
          : plan;

      // Step 2: Execute deterministically via restricted zero-eval query engine
      const result: QueryResult = executeQueryPlan(adjustedPlan, currentRows, profile);

      const initialAnswer = `${result.plan.title}: ${result.headlineFormatted || "Computed"} across ${currentRows.length.toLocaleString()} rows.`;
      const initialKeyFinding = result.headlineFormatted
        ? `Top computed result: ${result.headlineFormatted}.`
        : "Calculation completed directly from the active dataset.";

      const assistantMsg: AnalystMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: initialAnswer,
        timestamp: new Date().toISOString(),
        keyFinding: initialKeyFinding,
        methodology: result.executionSummary,
        caveat:
          "Results reflect the current approved dataset version. Correlation never implies causation.",
        result,
        followUps: plan.followUpSuggestions || suggestedQuestions.slice(0, 3),
        source,
        error: fallbackReason && source === "local" ? fallbackReason : undefined,
      };

      // Render chart & exact computed result immediately!
      onAddMessages([assistantMsg]);
      setSelectedResultMsgId(assistantMsgId);
      scrollToBottom();

      // Step 3: Enrich explanation using exact computed rows (non-blocking feel)
      if (source === "gemini") {
        setLoadingStage("Writing explanation from computed results...");
        try {
          const expRes = await fetchWithTimeout(
            "/api/ai/explain",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                question: q,
                datasetName: dataset.name,
                planTitle: result.plan.title,
                executionSummary: result.executionSummary,
                headlineMetric: result.headlineFormatted,
                resultRows: result.rows.slice(0, 20),
                stats: result.stats,
              }),
            },
            18000
          );
          if (expRes.ok) {
            const expData = await expRes.json();
            const e = expData.explanation;
            if (e) {
              onUpdateMessage(assistantMsgId, {
                text: e.answer || initialAnswer,
                keyFinding: e.keyFinding || initialKeyFinding,
                methodology: e.methodology || result.executionSummary,
                caveat: e.caveat || assistantMsg.caveat,
                followUps:
                  Array.isArray(e.followUpSuggestions) && e.followUpSuggestions.length > 0
                    ? e.followUpSuggestions
                    : assistantMsg.followUps,
              });
            }
          }
        } catch {
          // Keep the deterministic computed answer already displayed on screen
        }
      }
    } catch (err) {
      onAddMessages([
        {
          id: `m_err_${Date.now() + 2}`,
          role: "assistant",
          text: "Unable to complete that analytical query right now.",
          error: err instanceof Error ? err.message : "Unknown error",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoadingStage(null);
      scrollToBottom();
    }
  };

  const handleSave = (includeInDeck: boolean, pin: boolean) => {
    if (!activeResultMsg?.result) return;
    const r = activeResultMsg.result;
    onSaveChart({
      datasetId: dataset.id,
      title: r.plan.title,
      chartType: activeChartType,
      xKey: r.xKey,
      yKey: r.yKey,
      xLabel: r.xLabel,
      yLabel: r.yLabel,
      unit: r.unit,
      rows: r.rows,
      explanation: activeResultMsg.keyFinding || r.executionSummary,
      pinnedToDashboard: pin,
      includeInDeck,
    });
    setSavedToast(
      includeInDeck ? "Added chart to Presentation Deck & Library" : "Saved chart to Dashboard"
    );
    setTimeout(() => setSavedToast(null), 2600);
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
          {dataset.name} · v{dataset.currentVersion} · Safe validated query execution (no raw SQL or arbitrary code)
        </p>
        <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
          Conversational AI Analyst
        </h1>
      </div>

      {/* Split Workspace: Chat Left | Chart & Result Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[600px]">
        {/* Chat Column */}
        <div className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden h-[640px]">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-4 py-4">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Ask plain-language questions about <strong>{dataset.name}</strong>. Every question is compiled into a validated query plan, executed deterministically against your approved rows, and visualized automatically.
                </p>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Suggested questions
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {suggestedQuestions.map((sq) => (
                      <button
                        key={sq}
                        type="button"
                        onClick={() => void askQuestion(sq)}
                        className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        {sq}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={
                    m.role === "user"
                      ? "ml-8 rounded-xl bg-blue-600 text-white px-3.5 py-2.5 text-xs leading-relaxed"
                      : "mr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-3 text-xs space-y-2"
                  }
                >
                  <p className={m.role === "user" ? "text-white" : "text-slate-800 dark:text-slate-100 leading-relaxed"}>
                    {m.text}
                  </p>
                  {m.error && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">{m.error}</p>
                  )}
                  {m.role === "assistant" && m.result && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedResultMsgId(m.id);
                          setChartTypeOverride(null);
                        }}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        View visualization: {m.result.plan.title}
                      </button>
                      {m.source === "local" && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Computed with instant local query planner
                        </p>
                      )}
                      {m.followUps && m.followUps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.followUps.slice(0, 2).map((fu) => (
                            <button
                              key={fu}
                              type="button"
                              disabled={loading}
                              onClick={() => void askQuestion(fu)}
                              className="text-left text-[11px] px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-400 cursor-pointer disabled:opacity-50"
                            >
                              {fu}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
            {loadingStage && (
              <div className="mr-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-3.5 py-3 text-xs text-slate-600 dark:text-slate-300">
                {loadingStage}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(input);
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your data..."
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center justify-center p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              aria-label="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Visualization & Explanation Column */}
        <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 h-[640px] overflow-y-auto">
          {!activeResultMsg?.result ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
              <p className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Interactive Analysis Canvas
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Ask any business question on the left to automatically generate charts, verified calculations, and plain-language explanations here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    {activeResultMsg.result.plan.intent} · Columns: {activeResultMsg.result.columnsUsed.join(", ")}
                  </p>
                  <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-white">
                    {activeResultMsg.result.plan.title}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSave(false, true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Pin to Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(true, false)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    Add to Deck
                  </button>
                </div>
              </div>

              {savedToast && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{savedToast}</p>
              )}

              {/* Chart Type Switcher */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(["bar", "line", "area", "donut", "pie", "scatter", "kpi", "table"] as ChartType[]).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setChartTypeOverride(ct)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md capitalize cursor-pointer ${
                      activeChartType === ct
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {ct}
                  </button>
                ))}
              </div>

              <DynamicChart
                chartType={activeChartType}
                rows={activeResultMsg.result.rows}
                xKey={activeResultMsg.result.xKey}
                yKey={activeResultMsg.result.yKey}
                xLabel={activeResultMsg.result.xLabel}
                yLabel={activeResultMsg.result.yLabel}
                unit={activeResultMsg.result.unit}
                headlineFormatted={activeResultMsg.result.headlineFormatted}
                title={activeResultMsg.result.plan.title}
                darkMode={darkMode}
                height={300}
              />

              {/* Grounded Explanation & Verification Trace */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Key Finding</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeResultMsg.keyFinding}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">Validated Execution Trace</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeResultMsg.methodology || activeResultMsg.result.executionSummary}
                  </p>
                </div>
              </div>
              {activeResultMsg.caveat && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  Methodological note: {activeResultMsg.caveat}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
