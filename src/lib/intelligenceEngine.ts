import { CurrencyCode } from "../types/mdia";
import { DataRow, DatasetProfile } from "../types/datapilot";
import { toIsoDate, tryParseNumber } from "./dataEngine";
import { formatMoney } from "./mdiaEngine";

// ─────────────────────── Shared Helpers ───────────────────────

export function formatSmartMetric(
  value: number,
  columnName: string,
  currency: CurrencyCode = "INR"
): string {
  if (!Number.isFinite(value)) return "0";
  const lower = columnName.toLowerCase();
  if (
    lower.includes("revenue") ||
    lower.includes("sales") ||
    lower.includes("spend") ||
    lower.includes("cost") ||
    lower.includes("profit") ||
    lower.includes("price") ||
    lower.includes("value") ||
    lower.includes("budget") ||
    lower.includes("aov") ||
    lower.includes("cpa") ||
    lower.includes("amount")
  ) {
    return formatMoney(value, currency, true);
  }
  if (lower.includes("rate") || lower.includes("pct") || lower.includes("percent") || lower.includes("margin")) {
    return `${value.toFixed(1)}%`;
  }
  if (lower.includes("roas") || lower.includes("mer")) {
    return `${value.toFixed(2)}x`;
  }
  if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString("en-IN");
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

// ─────────────────────── 4. Root Cause Analysis Engine ───────────────────────

export interface SegmentContribution {
  segment: string;
  previous: number;
  current: number;
  delta: number;
  deltaPct: number | null;
  contributionPct: number | null; // % of total delta explained
  prevCount: number;
  curCount: number;
  direction: "positive" | "negative" | "flat";
}

export interface RootCauseCorrelationDriver {
  column: string;
  r: number;
  pValue: number;
  sampleSize: number;
  significant: boolean;
  strength: string;
  note: string;
}

export interface RootCauseResult {
  metricCol: string;
  segmentCol: string;
  aggregation: "sum" | "avg";
  periodBasis: "date_split" | "record_order_split";
  periodLabel: string;
  previousLabel: string;
  currentLabel: string;
  previousTotal: number;
  currentTotal: number;
  totalDelta: number;
  totalDeltaPct: number | null;
  previousRowCount: number;
  currentRowCount: number;
  segments: SegmentContribution[];
  topPositiveDrivers: SegmentContribution[];
  topNegativeDrags: SegmentContribution[];
  correlations: RootCauseCorrelationDriver[];
  limitations: string[];
  correlationVsCausationNote: string;
}

export function runRootCauseAnalysis(
  rows: DataRow[],
  profile: DatasetProfile,
  metricCol: string,
  segmentCol: string,
  dateCol?: string,
  aggregation: "sum" | "avg" = "sum"
): RootCauseResult | null {
  if (!metricCol || rows.length < 4) return null;

  let prevRows: DataRow[] = [];
  let curRows: DataRow[] = [];
  let periodBasis: RootCauseResult["periodBasis"] = "record_order_split";
  let previousLabel = "First half of records";
  let currentLabel = "Second half of records";

  if (dateCol) {
    const dated = rows
      .map((r) => ({ row: r, iso: toIsoDate(r[dateCol]) }))
      .filter((x): x is { row: DataRow; iso: string } => Boolean(x.iso))
      .sort((a, b) => a.iso.localeCompare(b.iso));

    const uniqueDates = Array.from(new Set(dated.map((d) => d.iso))).sort();
    if (uniqueDates.length >= 2) {
      periodBasis = "date_split";
      const splitIdx = Math.floor(uniqueDates.length / 2);
      const splitDate = uniqueDates[splitIdx];
      prevRows = dated.filter((d) => d.iso < splitDate).map((d) => d.row);
      curRows = dated.filter((d) => d.iso >= splitDate).map((d) => d.row);
      previousLabel = `${uniqueDates[0]} to ${uniqueDates[splitIdx - 1]}`;
      currentLabel = `${splitDate} to ${uniqueDates[uniqueDates.length - 1]}`;
    }
  }

  if (prevRows.length === 0 || curRows.length === 0) {
    const mid = Math.floor(rows.length / 2);
    prevRows = rows.slice(0, mid);
    curRows = rows.slice(mid);
    periodBasis = "record_order_split";
  }

  const aggValue = (subset: DataRow[]): number => {
    const nums = subset
      .map((r) => tryParseNumber(r[metricCol]))
      .filter((n): n is number => n !== null);
    if (nums.length === 0) return 0;
    const sum = nums.reduce((a, b) => a + b, 0);
    return aggregation === "avg" ? sum / nums.length : sum;
  };

  const previousTotal = aggValue(prevRows);
  const currentTotal = aggValue(curRows);
  const totalDelta = currentTotal - previousTotal;
  const totalDeltaPct = previousTotal !== 0 ? (totalDelta / Math.abs(previousTotal)) * 100 : null;

  // Segment-level decomposition
  const effectiveSegCol = segmentCol || "";
  const allSegVals = new Set<string>();
  const getSeg = (r: DataRow) => {
    if (!effectiveSegCol) return "Overall";
    const v = String(r[effectiveSegCol] ?? "(Missing)").trim();
    return v === "" ? "(Missing)" : v;
  };

  prevRows.forEach((r) => allSegVals.add(getSeg(r)));
  curRows.forEach((r) => allSegVals.add(getSeg(r)));

  const segments: SegmentContribution[] = Array.from(allSegVals).map((seg) => {
    const pSub = prevRows.filter((r) => getSeg(r) === seg);
    const cSub = curRows.filter((r) => getSeg(r) === seg);
    const previous = aggValue(pSub);
    const current = aggValue(cSub);
    const delta = current - previous;
    const deltaPct = previous !== 0 ? (delta / Math.abs(previous)) * 100 : null;
    const contributionPct =
      aggregation === "sum" && Math.abs(totalDelta) > 0.0001
        ? (delta / Math.abs(totalDelta)) * 100
        : null;
    const direction: SegmentContribution["direction"] =
      delta > 0.0001 ? "positive" : delta < -0.0001 ? "negative" : "flat";

    return {
      segment: seg,
      previous,
      current,
      delta,
      deltaPct,
      contributionPct,
      prevCount: pSub.length,
      curCount: cSub.length,
      direction,
    };
  });

  segments.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const topPositiveDrivers = segments
    .filter((s) => s.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 4);

  const topNegativeDrags = segments
    .filter((s) => s.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 4);

  // Correlated numeric drivers (explicitly marked as correlation, not causation)
  const correlations: RootCauseCorrelationDriver[] = profile.correlations
    .filter((p) => p.colA === metricCol || p.colB === metricCol)
    .sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
    .slice(0, 5)
    .map((p) => {
      const other = p.colA === metricCol ? p.colB : p.colA;
      const dir = p.r >= 0 ? "moves together with" : "moves inversely with";
      return {
        column: other,
        r: p.r,
        pValue: p.pValue,
        sampleSize: p.sampleSize,
        significant: p.significant,
        strength: p.strength,
        note: p.significant
          ? `${other} ${dir} ${metricCol} (r=${p.r.toFixed(2)}, p=${p.pValue.toFixed(3)}). Observational association only — not proven causation.`
          : `${other} shows weak or non-significant co-movement (r=${p.r.toFixed(2)}, p=${p.pValue.toFixed(3)}).`,
      };
    });

  // Honest, data-derived analytical limitations
  const limitations: string[] = [];
  if (periodBasis === "record_order_split") {
    limitations.push(
      "No valid date column was selected, so periods were split by row order (first half vs second half). Upload or select a date column for true historical comparison."
    );
  }
  const metricProfile = profile.columns.find((c) => c.name === metricCol);
  if (metricProfile && metricProfile.missingPct > 2) {
    limitations.push(
      `"${metricCol}" has ${metricProfile.missingPct.toFixed(1)}% missing values, which can bias period totals or averages.`
    );
  }
  if (rows.length < 40) {
    limitations.push(
      `Small sample size (${rows.length} rows total). Segment-level swings can reflect random noise rather than durable shifts.`
    );
  }
  const ratio = Math.max(prevRows.length, curRows.length) / Math.max(1, Math.min(prevRows.length, curRows.length));
  if (ratio > 1.35) {
    limitations.push(
      `Period row counts are unbalanced (${prevRows.length} prior vs ${curRows.length} current). Compare averages alongside totals.`
    );
  }
  limitations.push(
    "External factors not present in this dataset (seasonality, competitor pricing, stockouts, promos, macro demand) cannot be ruled out."
  );

  return {
    metricCol,
    segmentCol: effectiveSegCol || "Overall",
    aggregation,
    periodBasis,
    periodLabel: `${previousLabel} vs ${currentLabel}`,
    previousLabel,
    currentLabel,
    previousTotal,
    currentTotal,
    totalDelta,
    totalDeltaPct,
    previousRowCount: prevRows.length,
    currentRowCount: curRows.length,
    segments: segments.slice(0, 12),
    topPositiveDrivers,
    topNegativeDrags,
    correlations,
    limitations,
    correlationVsCausationNote:
      "Segment decomposition shows arithmetic contribution to the observed change, and Pearson correlations show statistical co-movement. Neither proves root causation without a controlled A/B experiment or causal holdout.",
  };
}

// ─────────────────────── 5. What-if Scenario Simulator ───────────────────────

export interface ScenarioInputs {
  volumePct: number; // -50 to +100 (% change in orders/conversions/units/rows)
  pricePct: number; // -30 to +50 (% change in avg value/AOV/price)
  spendPct: number; // -50 to +100 (% change in cost/spend)
  efficiencyPct: number; // -30 to +50 (% change in conversion/yield efficiency)
}

export const DEFAULT_SCENARIO_INPUTS: ScenarioInputs = {
  volumePct: 0,
  pricePct: 0,
  spendPct: 0,
  efficiencyPct: 0,
};

export interface SavedScenarioRecord {
  id: string;
  datasetId: string;
  name: string;
  inputs: ScenarioInputs;
  revenueBaseline: number;
  revenueProjected: number;
  revenueLow: number;
  revenueHigh: number;
  costBaseline: number;
  costProjected: number;
  profitBaseline: number;
  profitProjected: number;
  efficiencyLabel: string;
  efficiencyBaseline: number;
  efficiencyProjected: number;
  createdAt: string;
}

export interface ScenarioSimulationResult {
  hasCostColumn: boolean;
  revenueCol: string;
  costCol: string | null;
  volumeCol: string | null;
  baseline: {
    revenue: number;
    cost: number;
    profit: number;
    volume: number;
    efficiency: number; // ROAS if cost exists, else Margin % or AOV
    efficiencyLabel: string;
  };
  projected: {
    revenue: number;
    revenueLow: number;
    revenueHigh: number;
    cost: number;
    profit: number;
    profitLow: number;
    profitHigh: number;
    volume: number;
    efficiency: number;
  };
  uncertaintyPct: number;
  assumptions: string[];
  uncertaintyNote: string;
}

function findBestColumn(columns: string[], keywords: string[]): string | null {
  const lower = columns.map((c) => ({ raw: c, l: c.toLowerCase() }));
  for (const kw of keywords) {
    const match = lower.find((c) => c.l.includes(kw));
    if (match) return match.raw;
  }
  return null;
}

export function runScenarioSimulation(
  rows: DataRow[],
  profile: DatasetProfile,
  inputs: ScenarioInputs,
  overrideRevenueCol?: string
): ScenarioSimulationResult | null {
  if (rows.length === 0 || profile.numericColumns.length === 0) return null;

  const numCols = profile.numericColumns;
  const revenueCol =
    overrideRevenueCol && numCols.includes(overrideRevenueCol)
      ? overrideRevenueCol
      : findBestColumn(numCols, ["conv. value", "purchase conversion value", "revenue", "sales", "total price", "amount", "income", "value"]) ||
        profile.potentialTargetColumn ||
        numCols[0];

  const costCol = findBestColumn(
    numCols.filter((c) => c !== revenueCol),
    ["amount spent", "cost", "spend", "expense", "cogs", "ad_spend", "budget"]
  );

  const volumeCol = findBestColumn(
    numCols.filter((c) => c !== revenueCol && c !== costCol),
    ["purchases", "conversions", "orders", "quantity", "units", "clicks", "sessions", "leads"]
  );

  const sumCol = (col: string | null) =>
    col
      ? rows.reduce((acc, r) => acc + (tryParseNumber(r[col]) ?? 0), 0)
      : 0;

  const baseRev = Math.max(0, sumCol(revenueCol));
  const baseCost = costCol ? Math.max(0, sumCol(costCol)) : baseRev * 0.6;
  const baseVolume = volumeCol ? Math.max(1, sumCol(volumeCol)) : rows.length;
  const baseProfit = baseRev - baseCost;
  const hasCostColumn = Boolean(costCol);

  const efficiencyLabel = hasCostColumn ? "Return on Spend (ROAS)" : "Avg Value / Unit";
  const baseEff = hasCostColumn
    ? baseCost > 0
      ? baseRev / baseCost
      : 0
    : baseVolume > 0
    ? baseRev / baseVolume
    : 0;

  // Apply realistic diminishing returns on steep spend/volume jumps
  const volMult = 1 + inputs.volumePct / 100;
  const priceMult = 1 + inputs.pricePct / 100;
  const spendMult = 1 + inputs.spendPct / 100;
  const effMult = 1 + inputs.efficiencyPct / 100;

  // Price elasticity haircut (-0.35): raising prices sharply dampens volume slightly
  const elasticityFactor =
    inputs.pricePct > 0 ? Math.max(0.75, 1 - (inputs.pricePct / 100) * 0.35) : 1 + Math.abs(inputs.pricePct / 100) * 0.15;

  // Diminishing returns for steep spend increases (>25%)
  const spendEfficiencyHaircut =
    inputs.spendPct > 25 ? Math.max(0.8, 1 - ((inputs.spendPct - 25) / 100) * 0.25) : 1;

  const projVolume = Math.max(0, baseVolume * volMult * elasticityFactor * (hasCostColumn ? 1 + (inputs.spendPct / 100) * 0.6 * spendEfficiencyHaircut : 1));
  const projRev = Math.max(
    0,
    baseRev * volMult * priceMult * effMult * elasticityFactor * (hasCostColumn ? 1 + (inputs.spendPct / 100) * 0.65 * spendEfficiencyHaircut : 1)
  );
  const projCost = Math.max(
    0,
    hasCostColumn ? baseCost * spendMult : baseCost * volMult * Math.max(0.7, spendMult)
  );
  const projProfit = projRev - projCost;
  const projEff = hasCostColumn
    ? projCost > 0
      ? projRev / projCost
      : 0
    : projVolume > 0
    ? projRev / projVolume
    : 0;

  // Uncertainty band widens with magnitude of hypothetical changes + missing data
  const changeMagnitude =
    Math.abs(inputs.volumePct) +
    Math.abs(inputs.pricePct) +
    Math.abs(inputs.spendPct) +
    Math.abs(inputs.efficiencyPct);
  const qualityPenalty = Math.max(0, (100 - profile.quality.overallScore) * 0.15);
  const uncertaintyPct = Math.min(35, Math.max(4, Math.round(changeMagnitude * 0.16 + qualityPenalty)));

  const revLow = Math.max(0, projRev * (1 - uncertaintyPct / 100));
  const revHigh = projRev * (1 + uncertaintyPct / 100);
  const profitLow = revLow - projCost;
  const profitHigh = revHigh - projCost;

  const assumptions = [
    hasCostColumn
      ? `Incremental spend scales volume at 0.6x–0.65x elasticity with diminishing returns above +25% spend.`
      : `No explicit cost/spend column found; baseline cost assumed at 60% of "${revenueCol}" for margin illustration.`,
    `Price adjustments apply a -0.35 demand elasticity factor (raising price slightly trims unit volume).`,
    `Uncertainty band (±${uncertaintyPct}%) accounts for magnitude of change (${changeMagnitude}% total delta) and dataset quality (${profile.quality.overallScore}/100).`,
  ];

  return {
    hasCostColumn,
    revenueCol,
    costCol,
    volumeCol,
    baseline: {
      revenue: baseRev,
      cost: baseCost,
      profit: baseProfit,
      volume: baseVolume,
      efficiency: baseEff,
      efficiencyLabel,
    },
    projected: {
      revenue: projRev,
      revenueLow: revLow,
      revenueHigh: revHigh,
      cost: projCost,
      profit: projProfit,
      profitLow,
      profitHigh,
      volume: projVolume,
      efficiency: projEff,
    },
    uncertaintyPct,
    assumptions,
    uncertaintyNote: `Directional planning estimate (±${uncertaintyPct}% confidence band). Validate large shifts through a controlled holdout or A/B experiment.`,
  };
}

// ─────────────────────── 6. AI Data Storytelling Engine ───────────────────────

export interface DataStoryItem {
  id: string;
  title: string;
  confidence: "High" | "Medium" | "Low";
  whatHappened: string;
  whatChanged: string;
  contributingSegments: string;
  whyItMatters: string;
  investigateNext: string;
  recommendedAction: string;
  limitation: string;
  evidenceSummary: string;
  source: "ai" | "calculated";
}

export function extractStorytellingFacts(
  rca: RootCauseResult | null,
  profile: DatasetProfile,
  currency: CurrencyCode = "INR"
): Array<{ label: string; detail: string; metricValue?: string }> {
  const facts: Array<{ label: string; detail: string; metricValue?: string }> = [];
  if (rca) {
    facts.push({
      label: "Primary Period Shift",
      detail: `${rca.metricCol} (${rca.aggregation}) moved from ${formatSmartMetric(rca.previousTotal, rca.metricCol, currency)} (${rca.previousLabel}) to ${formatSmartMetric(rca.currentTotal, rca.metricCol, currency)} (${rca.currentLabel}).`,
      metricValue: `${rca.totalDelta >= 0 ? "+" : ""}${formatSmartMetric(rca.totalDelta, rca.metricCol, currency)}${rca.totalDeltaPct !== null ? ` (${rca.totalDeltaPct >= 0 ? "+" : ""}${rca.totalDeltaPct.toFixed(1)}%)` : ""}`,
    });

    rca.topPositiveDrivers.slice(0, 3).forEach((d) => {
      facts.push({
        label: "Positive Segment Contributor",
        detail: `${rca.segmentCol} = "${d.segment}" grew from ${formatSmartMetric(d.previous, rca.metricCol, currency)} to ${formatSmartMetric(d.current, rca.metricCol, currency)} (${d.curCount} records).`,
        metricValue: `+${formatSmartMetric(d.delta, rca.metricCol, currency)}${d.contributionPct !== null ? ` (${d.contributionPct.toFixed(0)}% of net shift)` : ""}`,
      });
    });

    rca.topNegativeDrags.slice(0, 3).forEach((d) => {
      facts.push({
        label: "Negative Segment Drag",
        detail: `${rca.segmentCol} = "${d.segment}" fell from ${formatSmartMetric(d.previous, rca.metricCol, currency)} to ${formatSmartMetric(d.current, rca.metricCol, currency)} (${d.curCount} records).`,
        metricValue: `${formatSmartMetric(d.delta, rca.metricCol, currency)}${d.contributionPct !== null ? ` (${d.contributionPct.toFixed(0)}% of net shift)` : ""}`,
      });
    });

    rca.correlations.slice(0, 3).forEach((c) => {
      facts.push({
        label: c.significant ? "Statistically Significant Correlation" : "Observed Correlation",
        detail: c.note,
        metricValue: `r=${c.r.toFixed(2)}, p=${c.pValue.toFixed(3)}`,
      });
    });
  }

  if (profile.outlierCellCount > 0) {
    facts.push({
      label: "Outliers Detected",
      detail: `${profile.outlierCellCount} statistical outlier cells detected across numeric columns; review before generalizing totals.`,
      metricValue: `${profile.outlierCellCount} cells`,
    });
  }
  if (profile.missingPct > 0.5) {
    facts.push({
      label: "Data Completeness",
      detail: `${profile.missingPct.toFixed(1)}% of all cells are missing; overall quality score is ${profile.quality.overallScore}/100.`,
      metricValue: `${profile.quality.overallScore}/100`,
    });
  }
  return facts;
}

export function buildLocalDataStories(
  rca: RootCauseResult | null,
  profile: DatasetProfile,
  currency: CurrencyCode = "INR"
): DataStoryItem[] {
  const stories: DataStoryItem[] = [];
  if (!rca) return stories;

  const metric = rca.metricCol;
  const segCol = rca.segmentCol;
  const deltaStr = `${rca.totalDelta >= 0 ? "+" : ""}${formatSmartMetric(rca.totalDelta, metric, currency)}`;
  const pctStr =
    rca.totalDeltaPct !== null
      ? `${rca.totalDeltaPct >= 0 ? "+" : ""}${rca.totalDeltaPct.toFixed(1)}%`
      : "N/A";
  const topPos = rca.topPositiveDrivers[0];
  const topNeg = rca.topNegativeDrags[0];

  // Story 1: Headline KPI Movement
  stories.push({
    id: "story_headline",
    title: `${metric.replace(/_/g, " ")} ${rca.totalDelta >= 0 ? "increased" : "declined"} ${pctStr} across periods`,
    confidence: rca.previousRowCount + rca.currentRowCount >= 50 ? "High" : "Medium",
    whatHappened: `Total ${metric.replace(/_/g, " ")} (${rca.aggregation}) shifted from ${formatSmartMetric(rca.previousTotal, metric, currency)} in the prior window to ${formatSmartMetric(rca.currentTotal, metric, currency)} in the latest window.`,
    whatChanged: `Net movement of ${deltaStr} (${pctStr}) comparing ${rca.previousLabel} (${rca.previousRowCount} rows) against ${rca.currentLabel} (${rca.currentRowCount} rows).`,
    contributingSegments: [
      topPos
        ? `Largest lift: "${topPos.segment}" (+${formatSmartMetric(topPos.delta, metric, currency)})`
        : null,
      topNeg
        ? `Largest drag: "${topNeg.segment}" (${formatSmartMetric(topNeg.delta, metric, currency)})`
        : null,
    ]
      .filter(Boolean)
      .join(" · ") || `Measured across ${rca.segments.length} ${segCol} groups.`,
    whyItMatters:
      rca.totalDelta >= 0
        ? `Sustaining momentum in leading ${segCol} groups compounds total output without raising baseline overhead.`
        : `Addressing the negative swing protects headline revenue/efficiency before the decline compounds next period.`,
    investigateNext: `Check whether the shift came from record volume changes (${rca.previousRowCount} → ${rca.currentRowCount} rows) or per-record unit performance inside "${(topNeg || topPos)?.segment || "top segments"}".`,
    recommendedAction: topNeg
      ? `Audit "${topNeg.segment}" immediately for operational, targeting, or pricing friction and run a focused recovery test.`
      : `Double down on "${topPos?.segment || "top performers"}" with controlled incremental investment and monitor marginal return.`,
    limitation: rca.limitations[0] || "Observational comparison cannot rule out seasonality or external events.",
    evidenceSummary: `${metric}: ${formatSmartMetric(rca.previousTotal, metric, currency)} → ${formatSmartMetric(rca.currentTotal, metric, currency)} (${deltaStr}, ${pctStr})`,
    source: "calculated",
  });

  // Story 2: Biggest Segment Drag (if any)
  if (topNeg) {
    stories.push({
      id: "story_drag",
      title: `Drag alert: ${topNeg.segment} declined ${topNeg.deltaPct !== null ? `${topNeg.deltaPct.toFixed(1)}%` : ""}`,
      confidence: topNeg.curCount >= 10 ? "High" : "Medium",
      whatHappened: `Within ${segCol}, "${topNeg.segment}" recorded the largest absolute drop in ${metric.replace(/_/g, " ")}.`,
      whatChanged: `Moved from ${formatSmartMetric(topNeg.previous, metric, currency)} (${topNeg.prevCount} rows) down to ${formatSmartMetric(topNeg.current, metric, currency)} (${topNeg.curCount} rows), a change of ${formatSmartMetric(topNeg.delta, metric, currency)}.`,
      contributingSegments:
        topNeg.contributionPct !== null
          ? `"${topNeg.segment}" accounts for ${Math.abs(topNeg.contributionPct).toFixed(0)}% of the magnitude of the overall ${metric} shift.`
          : `Largest negative contributor among ${rca.segments.length} segments evaluated.`,
      whyItMatters: `Recovering even half of this ${formatSmartMetric(Math.abs(topNeg.delta), metric, currency)} drop would materially improve aggregate ${metric.replace(/_/g, " ")}.`,
      investigateNext: `Segment "${topNeg.segment}" by secondary attributes (date, sub-category, channel, or outliers) to confirm if the drop is isolated or systemic.`,
      recommendedAction: `Pause low-efficiency spend or run a structured A/B diagnostic on "${topNeg.segment}" before allocating additional budget.`,
      limitation: `Based on ${topNeg.prevCount} prior and ${topNeg.curCount} current records; external factors are not included in this dataset.`,
      evidenceSummary: `${segCol}="${topNeg.segment}": ${formatSmartMetric(topNeg.previous, metric, currency)} → ${formatSmartMetric(topNeg.current, metric, currency)}`,
      source: "calculated",
    });
  }

  // Story 3: Top Correlation Driver (explicitly Correlation != Causation)
  const topCorr = rca.correlations[0];
  if (topCorr) {
    stories.push({
      id: "story_correlation",
      title: `${topCorr.column.replace(/_/g, " ")} shows ${topCorr.strength.toLowerCase()} association with ${metric.replace(/_/g, " ")}`,
      confidence: topCorr.significant ? "High" : "Low",
      whatHappened: `Across ${topCorr.sampleSize} paired observations, ${topCorr.column} exhibits a ${topCorr.strength.toLowerCase()} ${topCorr.r >= 0 ? "positive" : "negative"} linear relationship with ${metric}.`,
      whatChanged: `Pearson correlation measured at r = ${topCorr.r.toFixed(2)} (p = ${topCorr.pValue.toFixed(4)}).`,
      contributingSegments: `Statistically ${topCorr.significant ? "significant at p < 0.05" : "not significant at p < 0.05"} across the entire dataset.`,
      whyItMatters: `Tracking ${topCorr.column} can serve as an early indicator when monitoring swings in ${metric.replace(/_/g, " ")}.`,
      investigateNext: `Test whether changes in ${topCorr.column} actually drive ${metric} using a controlled holdout or experiment—avoid assuming causation from r=${topCorr.r.toFixed(2)}.`,
      recommendedAction: `Simulate adjustments to ${topCorr.column} inside the What-if Scenario Simulator to bound conservative vs optimistic upside.`,
      limitation: `Correlation does not prove causation. Confounding variables or reverse causality may explain part of the relationship.`,
      evidenceSummary: `Pearson r=${topCorr.r.toFixed(2)} · p=${topCorr.pValue.toFixed(4)} · n=${topCorr.sampleSize}`,
      source: "calculated",
    });
  }

  return stories;
}
