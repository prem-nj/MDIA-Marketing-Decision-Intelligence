import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "" || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error("GEMINI_API_KEY is not configured on the server.");
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

const FAST_MODEL = "gemini-3.5-flash-lite";

function parseJsonSafely(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(cleaned || "{}");
}

export interface AnalystColumnMeta {
  name: string;
  type: string;
  uniqueCount: number;
  missingCount: number;
  sampleValues: string[];
  min?: number;
  max?: number;
  mean?: number;
}

export interface AnalystRequestBody {
  question: string;
  datasetName: string;
  rowCount: number;
  columns: AnalystColumnMeta[];
  history?: Array<{ role: "user" | "assistant"; text: string; queryPlan?: unknown }>;
}

const QUERY_PLAN_SCHEMA = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      enum: ["aggregate", "trend", "comparison", "ranking", "distribution", "correlation", "anomaly", "kpi"],
    },
    title: { type: "string" },
    reasoning: { type: "string" },
    groupBy: { type: "string" },
    dateGrain: { type: "string", enum: ["none", "day", "month", "quarter", "year"] },
    metric: { type: "string" },
    secondaryMetric: { type: "string" },
    aggregation: {
      type: "string",
      enum: ["sum", "avg", "median", "min", "max", "count", "count_distinct", "ratio"],
    },
    numerator: { type: "string" },
    denominator: { type: "string" },
    filters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          column: { type: "string" },
          operator: { type: "string", enum: ["eq", "neq", "gt", "gte", "lt", "lte", "contains"] },
          value: { type: "string" },
        },
        required: ["column", "operator", "value"],
      },
    },
    sortBy: { type: "string", enum: ["value", "label"] },
    sortOrder: { type: "string", enum: ["asc", "desc"] },
    limit: { type: "integer" },
    chartType: {
      type: "string",
      enum: ["bar", "line", "area", "pie", "donut", "scatter", "histogram", "kpi", "table"],
    },
    followUpSuggestions: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["intent", "title", "reasoning", "aggregation", "chartType", "followUpSuggestions"],
};

export async function handleAnalystPlan(body: AnalystRequestBody) {
  if (!body || typeof body.question !== "string" || !body.question.trim()) {
    const err = new Error("Question is required.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (!Array.isArray(body.columns) || body.columns.length === 0) {
    const err = new Error("Dataset columns metadata is required.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = getAiClient();
  const safeQuestion = body.question.trim().slice(0, 1000);
  const columnsDesc = body.columns
    .slice(0, 60)
    .map(
      (c) =>
        `- "${c.name}" (${c.type}, ${c.uniqueCount} unique, ${c.missingCount} missing${
          typeof c.min === "number" ? `, range ${c.min}..${c.max}, avg ${c.mean?.toFixed(2)}` : ""
        }, samples: [${c.sampleValues.slice(0, 4).join(", ")}])`
    )
    .join("\n");

  const recentHistory = (body.history || [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Analyst"}: ${String(m.text).slice(0, 300)}`)
    .join("\n");

  const systemInstruction = `You are a senior data analyst translating natural language business questions into a STRICT, SAFE, VALIDATED JSON query plan.
Rules:
1. ONLY reference exact column names present in the provided dataset schema. Never invent columns.
2. Never output SQL, Python, or executable code.
3. Choose the best chartType for the question:
   - Time trends -> "line" or "area" with dateGrain ("month", "quarter", or "year")
   - Category comparisons / rankings -> "bar"
   - Part-to-whole (<= 6 groups) -> "donut" or "pie"
   - Two numeric variables correlation -> "scatter" (set metric = X, secondaryMetric = Y, intent = "correlation")
   - Single number headline -> "kpi"
   - Numeric distribution -> "histogram"
   - Anomalies -> "bar" or "scatter" with intent = "anomaly"
4. For ratio questions like conversion rate or profit margin, set aggregation = "ratio" and specify numerator and denominator.
5. Set groupBy to "" (empty string) when computing a single scalar KPI or histogram/scatter.
6. Set limit to 0 for no limit (especially for "which X is highest/lowest" so the bar chart compares all X sorted cleanly), or a positive integer when the user specifies a count (e.g. 5 for "top five", 10 for "top ten").
7. Always provide 3 concise, relevant follow-up questions the user might ask next.`;

  const prompt = `Dataset: ${body.datasetName} (${body.rowCount} rows)
Schema:
${columnsDesc}

${recentHistory ? `Conversation context:\n${recentHistory}\n` : ""}
User Question: ${safeQuestion}

Return the validated JSON query plan.`;

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: QUERY_PLAN_SCHEMA,
    },
  });

  return parseJsonSafely(interaction.output_text);
}

const EXPLAIN_SCHEMA = {
  type: "object",
  properties: {
    answer: { type: "string" },
    keyFinding: { type: "string" },
    methodology: { type: "string" },
    caveat: { type: "string" },
    followUpSuggestions: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["answer", "keyFinding", "methodology", "caveat", "followUpSuggestions"],
};

export interface ExplainRequestBody {
  question: string;
  datasetName: string;
  planTitle: string;
  executionSummary: string;
  headlineMetric?: string;
  resultRows: Array<Record<string, string | number | null>>;
  stats?: Record<string, string | number | null>;
}

export async function handleAnalystExplain(body: ExplainRequestBody) {
  if (!body || !body.question) {
    const err = new Error("Question and computed results are required.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = getAiClient();
  const sampleRows = (body.resultRows || []).slice(0, 20);

  const systemInstruction = `You are a clear, honest executive data analyst explaining COMPUTED analytical results.
Rules:
1. Only cite numbers present in the provided computed results and statistics. NEVER fabricate or extrapolate figures.
2. Do NOT claim causation from correlation. Use phrases like "is associated with" or "co-occurs with".
3. Do NOT claim statistical significance unless a p-value < 0.05 is explicitly provided in the stats object.
4. Keep prose crisp, business-friendly, and free of jargon or markdown clutter.
5. In 'caveat', note one genuine limitation (e.g., missingness, sample size, aggregation hides sub-segments, or correlation vs causation).`;

  const prompt = `Dataset: ${body.datasetName}
User Question: ${String(body.question).slice(0, 600)}
Analysis Performed: ${body.planTitle}
Execution Steps: ${body.executionSummary}
${body.headlineMetric ? `Headline Result: ${body.headlineMetric}` : ""}
${body.stats ? `Statistical Metrics: ${JSON.stringify(body.stats)}` : ""}
Computed Output Rows (top ${sampleRows.length}):
${JSON.stringify(sampleRows, null, 2)}

Write the grounded analytical explanation.`;

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: EXPLAIN_SCHEMA,
    },
  });

  return parseJsonSafely(interaction.output_text);
}

const INSIGHTS_SCHEMA = {
  type: "object",
  properties: {
    executiveSummary: { type: "string" },
    insights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          category: {
            type: "string",
            enum: ["trend", "anomaly", "correlation", "opportunity", "risk", "segment"],
          },
          finding: { type: "string" },
          supportingEvidence: { type: "string" },
          businessImpact: { type: "string" },
          confidence: { type: "string", enum: ["High", "Medium", "Low"] },
          recommendedAction: { type: "string" },
          limitation: { type: "string" },
        },
        required: [
          "title",
          "category",
          "finding",
          "supportingEvidence",
          "businessImpact",
          "confidence",
          "recommendedAction",
          "limitation",
        ],
      },
    },
  },
  required: ["executiveSummary", "insights"],
};

export interface InsightsRequestBody {
  datasetName: string;
  rowCount: number;
  qualityScore: number;
  computedFacts: Array<{ type: string; summary: string; metric?: string; pValue?: number }>;
  kpis: Array<{ label: string; value: string; note?: string }>;
}

export async function handleInsightsGeneration(body: InsightsRequestBody) {
  if (!body || !Array.isArray(body.computedFacts) || body.computedFacts.length === 0) {
    const err = new Error("Computed statistical facts are required.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = getAiClient();

  const systemInstruction = `You are a Decision Intelligence strategist transforming verified statistical findings into executive insights and actionable recommendations.
Rules:
1. Ground EVERY insight strictly in the provided computed facts and KPIs. Never invent numbers or external explanations not supported by the data.
2. Never present correlation as causation.
3. Never claim statistical significance unless a pValue < 0.05 is present in the fact.
4. Return 4 to 6 high-signal insights covering a mix of trends, segments, correlations, opportunities, and risks when facts support them.`;

  const prompt = `Dataset: ${body.datasetName} (${body.rowCount} rows, Data Quality Score: ${body.qualityScore}/100)
Key KPIs:
${(body.kpis || []).map((k) => `- ${k.label}: ${k.value}${k.note ? ` (${k.note})` : ""}`).join("\n")}

Verified Computed Statistical Facts:
${body.computedFacts
  .slice(0, 25)
  .map((f, i) => `${i + 1}. [${f.type}] ${f.summary}${f.metric ? ` | ${f.metric}` : ""}${typeof f.pValue === "number" ? ` | p=${f.pValue.toFixed(4)}` : ""}`)
  .join("\n")}

Generate the executive summary and structured insights with actionable recommendations.`;

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: INSIGHTS_SCHEMA,
    },
  });

  return parseJsonSafely(interaction.output_text);
}

const DECK_NARRATIVE_SCHEMA = {
  type: "object",
  properties: {
    executiveSummaryBullets: {
      type: "array",
      items: { type: "string" },
    },
    overallConclusion: { type: "string" },
    opportunities: {
      type: "array",
      items: { type: "string" },
    },
    risks: {
      type: "array",
      items: { type: "string" },
    },
    nextSteps: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["executiveSummaryBullets", "overallConclusion", "opportunities", "risks", "nextSteps"],
};

export interface PresentationNarrativeBody {
  title: string;
  datasetName: string;
  audience: string;
  detailLevel: string;
  kpis: Array<{ label: string; value: string }>;
  cleaningSummary: string;
  insights: Array<{ title: string; finding: string; recommendedAction: string }>;
}

export async function handlePresentationNarrative(body: PresentationNarrativeBody) {
  if (!body || !body.datasetName) {
    const err = new Error("Dataset metadata is required.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = getAiClient();

  const systemInstruction = `You are a management consultant preparing crisp, board-ready PowerPoint slide copy tailored to the specified audience (${body.audience || "Executive"}).
Use only the provided real KPIs, cleaning summary, and approved insights. Keep every bullet short (max 18 words) and data-grounded.`;

  const prompt = `Presentation Title: ${body.title}
Dataset: ${body.datasetName}
Target Audience: ${body.audience}
Detail Level: ${body.detailLevel}

KPIs:
${(body.kpis || []).map((k) => `- ${k.label}: ${k.value}`).join("\n")}

Data Cleaning Summary:
${body.cleaningSummary}

Approved Insights:
${(body.insights || []).slice(0, 8).map((i) => `- ${i.title}: ${i.finding} (Action: ${i.recommendedAction})`).join("\n")}

Generate slide-ready executive summary bullets, conclusion, opportunities, risks, and next steps.`;

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: DECK_NARRATIVE_SCHEMA,
    },
  });

  return parseJsonSafely(interaction.output_text);
}

const STORYTELLING_SCHEMA = {
  type: "object",
  properties: {
    stories: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          confidence: { type: "string", enum: ["High", "Medium", "Low"] },
          whatHappened: { type: "string" },
          whatChanged: { type: "string" },
          contributingSegments: { type: "string" },
          whyItMatters: { type: "string" },
          investigateNext: { type: "string" },
          recommendedAction: { type: "string" },
          limitation: { type: "string" },
          evidenceSummary: { type: "string" },
        },
        required: [
          "title",
          "confidence",
          "whatHappened",
          "whatChanged",
          "contributingSegments",
          "whyItMatters",
          "investigateNext",
          "recommendedAction",
          "limitation",
          "evidenceSummary",
        ],
      },
    },
  },
  required: ["stories"],
};

export interface StorytellingRequestBody {
  datasetName: string;
  metricColumn: string;
  segmentColumn: string;
  qualityScore: number;
  missingPct: number;
  rowCount: number;
  periodLabel: string;
  computedFacts: Array<{ label: string; detail: string; metricValue?: string }>;
}

export async function handleStorytellingGeneration(body: StorytellingRequestBody) {
  if (!body || !Array.isArray(body.computedFacts) || body.computedFacts.length === 0) {
    const err = new Error("Calculated statistical facts are required for storytelling.");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = getAiClient();

  const systemInstruction = `You are a senior executive data storyteller writing concise, crystal-clear 6-part analytical stories.
Rules:
1. EVERY number, delta, percentage, and segment name MUST come strictly from the provided Calculated Results. Never invent or guess figures.
2. Distinguish correlation from causation explicitly. Never claim a driver "caused" a change when only association/co-movement is measured.
3. For each story, write direct, jargon-free answers to:
   - whatHappened: 1-2 sentences stating the headline observation.
   - whatChanged: exact baseline vs current delta and period comparison.
   - contributingSegments: exact top positive/negative segments and their % share of the change.
   - whyItMatters: concrete business impact for revenue, cost, margin, or efficiency.
   - investigateNext: 1-2 specific follow-up questions or slices to verify before committing.
   - recommendedAction: concrete, measurable action step.
4. Always include a candid 'limitation' noting sample size, missing data, or confounding variables.
5. Return 3 to 4 distinct, high-value stories.`;

  const prompt = `Dataset: ${body.datasetName} (${body.rowCount} rows, Quality ${body.qualityScore}/100, Missing ${body.missingPct.toFixed(1)}%)
Focus KPI: ${body.metricColumn}
Primary Segment: ${body.segmentColumn}
Comparison Window: ${body.periodLabel}

Verified Calculated Results:
${body.computedFacts
  .slice(0, 24)
  .map((f, i) => `${i + 1}. [${f.label}] ${f.detail}${f.metricValue ? ` (${f.metricValue})` : ""}`)
  .join("\n")}

Generate the 3 to 4 grounded 6-part executive data stories.`;

  const interaction = await ai.interactions.create({
    model: FAST_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: "minimal" },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: STORYTELLING_SCHEMA,
    },
  });

  return parseJsonSafely(interaction.output_text);
}

export function extractHttpError(err: unknown): { status: number; message: string } {
  const anyErr = err as { statusCode?: number; status?: number; message?: string };
  const rawMessage = anyErr?.message || "Unexpected server error.";
  let status = anyErr?.statusCode || anyErr?.status || 500;
  if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("400")) {
    status = 400;
  } else if (rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("403")) {
    status = 403;
  } else if (rawMessage.includes("RESOURCE_EXHAUSTED") || rawMessage.includes("429")) {
    status = 429;
  }
  return { status, message: rawMessage };
}
