import { DataRow, DatasetProfile, InsightItem } from "../types/datapilot";
import { computeMean, computeStdDev, tryParseDate, tryParseNumber } from "./dataEngine";
import { formatMetricValue } from "./queryEngine";

export interface AdaptiveKPI {
  id: string;
  label: string;
  value: string;
  rawValue: number;
  column?: string;
  subtext: string;
  delta?: string;
  deltaPositive?: boolean;
  unit: string;
}

export function computeAdaptiveKPIs(rows: DataRow[], profile: DatasetProfile): AdaptiveKPI[] {
  const kpis: AdaptiveKPI[] = [];
  const findMetric = (re: RegExp) => profile.numericColumns.find((c) => re.test(c.toLowerCase()));

  const revCol = findMetric(/revenue|sales|attributed_revenue/);
  const expCol = findMetric(/expense|cost|ad_spend|spend/);
  const profitCol = findMetric(/^profit|net_profit/);
  const leadsCol = findMetric(/leads/);
  const convCol = findMetric(/conversions?$/);
  const unitsCol = findMetric(/units|qty|quantity|orders/);
  const dateCol = profile.dateColumns[0];

  const computePeriodDelta = (col: string): { delta?: string; deltaPositive?: boolean } => {
    if (!dateCol) return {};
    const dated = rows
      .map((r) => ({ d: tryParseDate(r[dateCol]), v: tryParseNumber(r[col]) }))
      .filter((x): x is { d: Date; v: number } => x.d !== null && x.v !== null)
      .sort((a, b) => a.d.getTime() - b.d.getTime());
    if (dated.length < 10) return {};
    const mid = Math.floor(dated.length / 2);
    const firstSum = dated.slice(0, mid).reduce((s, x) => s + x.v, 0);
    const secondSum = dated.slice(mid).reduce((s, x) => s + x.v, 0);
    if (firstSum === 0) return {};
    const pct = ((secondSum - firstSum) / Math.abs(firstSum)) * 100;
    return {
      delta: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% vs prior half`,
      deltaPositive: pct >= 0,
    };
  };

  if (revCol) {
    const vals = rows.map((r) => tryParseNumber(r[revCol])).filter((x): x is number => x !== null);
    const sum = vals.reduce((a, b) => a + b, 0);
    const d = computePeriodDelta(revCol);
    kpis.push({
      id: "kpi_rev",
      label: revCol.replace(/_/g, " "),
      value: formatMetricValue(sum, "$"),
      rawValue: sum,
      column: revCol,
      subtext: `Avg ${formatMetricValue(computeMean(vals), "$")} per record`,
      unit: "$",
      ...d,
    });
  }

  if (expCol) {
    const vals = rows.map((r) => tryParseNumber(r[expCol])).filter((x): x is number => x !== null);
    const sum = vals.reduce((a, b) => a + b, 0);
    const d = computePeriodDelta(expCol);
    kpis.push({
      id: "kpi_exp",
      label: expCol.replace(/_/g, " "),
      value: formatMetricValue(sum, "$"),
      rawValue: sum,
      column: expCol,
      subtext: `${vals.length.toLocaleString()} valid entries`,
      unit: "$",
      delta: d.delta,
      deltaPositive: d.deltaPositive === undefined ? undefined : !d.deltaPositive,
    });
  }

  if (profitCol) {
    const vals = rows.map((r) => tryParseNumber(r[profitCol])).filter((x): x is number => x !== null);
    const sum = vals.reduce((a, b) => a + b, 0);
    const d = computePeriodDelta(profitCol);
    kpis.push({
      id: "kpi_profit",
      label: profitCol.replace(/_/g, " "),
      value: formatMetricValue(sum, "$"),
      rawValue: sum,
      column: profitCol,
      subtext: `Derived profit metric`,
      unit: "$",
      ...d,
    });
  } else if (revCol && expCol) {
    const revSum = rows.reduce((s, r) => s + (tryParseNumber(r[revCol]) ?? 0), 0);
    const expSum = rows.reduce((s, r) => s + (tryParseNumber(r[expCol]) ?? 0), 0);
    const net = revSum - expSum;
    const margin = revSum > 0 ? (net / revSum) * 100 : 0;
    kpis.push({
      id: "kpi_net_est",
      label: "Net Contribution",
      value: formatMetricValue(net, "$"),
      rawValue: net,
      subtext: `${margin.toFixed(1)}% blended margin`,
      unit: "$",
    });
  }

  if (leadsCol && convCol) {
    const lSum = rows.reduce((s, r) => s + (tryParseNumber(r[leadsCol]) ?? 0), 0);
    const cSum = rows.reduce((s, r) => s + (tryParseNumber(r[convCol]) ?? 0), 0);
    const rate = lSum > 0 ? (cSum / lSum) * 100 : 0;
    kpis.push({
      id: "kpi_conv_rate",
      label: "Conversion Rate",
      value: `${rate.toFixed(1)}%`,
      rawValue: rate,
      subtext: `${cSum.toLocaleString()} conversions / ${lSum.toLocaleString()} leads`,
      unit: "%",
    });
  } else if (unitsCol) {
    const vals = rows.map((r) => tryParseNumber(r[unitsCol])).filter((x): x is number => x !== null);
    const sum = vals.reduce((a, b) => a + b, 0);
    const d = computePeriodDelta(unitsCol);
    kpis.push({
      id: "kpi_units",
      label: unitsCol.replace(/_/g, " "),
      value: sum.toLocaleString(),
      rawValue: sum,
      column: unitsCol,
      subtext: `Avg ${computeMean(vals).toFixed(1)} per order`,
      unit: "",
      ...d,
    });
  }

  // Fill remaining slots adaptively from real numeric columns
  const usedCols = new Set(kpis.map((k) => k.column).filter(Boolean));
  for (const col of profile.numericColumns) {
    if (kpis.length >= 4) break;
    if (usedCols.has(col)) continue;
    const vals = rows.map((r) => tryParseNumber(r[col])).filter((x): x is number => x !== null);
    const colProf = profile.columns.find((c) => c.name === col);
    const isAvgBetter = /score|rate|pct|age|roas|margin|discount/.test(col.toLowerCase()) || colProf?.type === "percentage";
    const aggVal = isAvgBetter ? computeMean(vals) : vals.reduce((a, b) => a + b, 0);
    const unit = colProf?.type === "currency" ? "$" : colProf?.type === "percentage" ? "%" : "";
    kpis.push({
      id: `kpi_${col}`,
      label: `${isAvgBetter ? "Avg " : ""}${col.replace(/_/g, " ")}`,
      value: formatMetricValue(aggVal, unit),
      rawValue: aggVal,
      column: col,
      subtext: `Range ${formatMetricValue(Math.min(...vals), unit)}–${formatMetricValue(Math.max(...vals), unit)}`,
      unit,
    });
  }

  // Guarantee Data Quality KPI card
  if (kpis.length < 4) {
    kpis.push({
      id: "kpi_quality",
      label: "Data Quality Score",
      value: `${profile.quality.overallScore}/100`,
      rawValue: profile.quality.overallScore,
      subtext: `${rows.length.toLocaleString()} rows · ${profile.missingPct.toFixed(1)}% missing`,
      unit: "",
    });
  }

  return kpis.slice(0, 4);
}

export interface ComputedFact {
  type: "trend" | "segment" | "correlation" | "anomaly" | "quality";
  summary: string;
  metric?: string;
  pValue?: number;
}

export function extractStatisticalFacts(
  rows: DataRow[],
  profile: DatasetProfile,
  rawProfile: DatasetProfile
): ComputedFact[] {
  const facts: ComputedFact[] = [];
  const target = profile.potentialTargetColumn || profile.numericColumns[0];
  const dateCol = profile.dateColumns[0];

  // 1. Quality comparison fact
  const qDelta = profile.quality.overallScore - rawProfile.quality.overallScore;
  facts.push({
    type: "quality",
    summary:
      qDelta > 0
        ? `Data quality improved from ${rawProfile.quality.overallScore}/100 to ${profile.quality.overallScore}/100 (+${qDelta} pts) after approved cleaning.`
        : `Current data quality score is ${profile.quality.overallScore}/100 (${profile.missingPct.toFixed(1)}% missing, ${profile.exactDuplicateCount} exact duplicates, ${profile.outlierCellCount} IQR outliers).`,
  });

  // 2. Period-over-period trend
  if (target && dateCol) {
    const monthly = new Map<string, number>();
    rows.forEach((r) => {
      const d = tryParseDate(r[dateCol]);
      const v = tryParseNumber(r[target]);
      if (!d || v === null) return;
      const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthly.set(m, (monthly.get(m) || 0) + v);
    });
    const sorted = Array.from(monthly.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    if (sorted.length >= 2) {
      const prev = sorted[sorted.length - 2];
      const curr = sorted[sorted.length - 1];
      const deltaPct = prev[1] !== 0 ? ((curr[1] - prev[1]) / Math.abs(prev[1])) * 100 : 0;
      facts.push({
        type: "trend",
        summary: `Monthly ${target} moved from ${Math.round(prev[1]).toLocaleString()} (${prev[0]}) to ${Math.round(curr[1]).toLocaleString()} (${curr[0]}), a ${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}% change.`,
        metric: `${deltaPct.toFixed(1)}%`,
      });
    }
  }

  // 3. Top and bottom segments across first 2 categorical cols
  if (target) {
    for (const cat of profile.categoricalColumns.slice(0, 2)) {
      const grp = new Map<string, number>();
      rows.forEach((r) => {
        const k = r[cat] === null || r[cat] === undefined ? "(Missing)" : String(r[cat]).trim();
        const v = tryParseNumber(r[target]);
        if (v !== null) grp.set(k, (grp.get(k) || 0) + v);
      });
      const ranked = Array.from(grp.entries()).sort((a, b) => b[1] - a[1]);
      if (ranked.length >= 2) {
        const total = ranked.reduce((s, x) => s + x[1], 0) || 1;
        const top = ranked[0];
        const bottom = ranked[ranked.length - 1];
        facts.push({
          type: "segment",
          summary: `By ${cat}, "${top[0]}" leads ${target} with ${Math.round(top[1]).toLocaleString()} (${((top[1] / total) * 100).toFixed(1)}% share), while "${bottom[0]}" trails at ${Math.round(bottom[1]).toLocaleString()} (${((bottom[1] / total) * 100).toFixed(1)}% share).`,
        });
      }
    }
  }

  // 4. Statistically tested correlations
  profile.correlations.slice(0, 3).forEach((c) => {
    if (Math.abs(c.r) >= 0.25) {
      facts.push({
        type: "correlation",
        summary: `Pearson correlation between "${c.colA}" and "${c.colB}" is r = ${c.r.toFixed(3)} (${c.strength}, n = ${c.sampleSize}${c.significant ? ", statistically significant at p < 0.05" : ", NOT statistically significant at p < 0.05"}).`,
        metric: `r=${c.r.toFixed(3)}`,
        pValue: c.pValue,
      });
    }
  });

  // 5. Anomaly check
  if (target) {
    const nums = rows.map((r) => tryParseNumber(r[target])).filter((x): x is number => x !== null);
    const mean = computeMean(nums);
    const std = computeStdDev(nums, mean);
    if (std > 0) {
      const zOutliers = nums.filter((n) => Math.abs((n - mean) / std) > 3);
      if (zOutliers.length > 0) {
        facts.push({
          type: "anomaly",
          summary: `${zOutliers.length} extreme observations in "${target}" exceed |Z-score| > 3 (max value ${Math.round(Math.max(...zOutliers)).toLocaleString()} vs mean ${Math.round(mean).toLocaleString()}).`,
        });
      }
    }
  }

  return facts;
}

export function buildLocalStatisticalInsights(
  datasetId: string,
  rows: DataRow[],
  profile: DatasetProfile,
  rawProfile: DatasetProfile
): InsightItem[] {
  const facts = extractStatisticalFacts(rows, profile, rawProfile);
  const now = new Date().toISOString();
  const insights: InsightItem[] = [];

  facts.forEach((f, idx) => {
    if (f.type === "segment") {
      insights.push({
        id: `ins_stat_${idx}_${datasetId}`,
        datasetId,
        title: `Segment Concentration Observed`,
        category: "opportunity",
        finding: f.summary,
        supportingEvidence: `Calculated directly across ${rows.length} rows in the active dataset version.`,
        businessImpact: "Rebalancing focus toward higher-performing segments or auditing lagging segments can materially shift overall totals.",
        confidence: "High",
        recommendedAction: "Inspect unit volume, discounting, and customer mix in both the leading and trailing segments before adjusting budgets.",
        limitation: "Aggregate totals can mask differences in order count, margin, or seasonality.",
        status: "new",
        includeInDeck: true,
        createdAt: now,
        source: "statistical",
      });
    } else if (f.type === "trend") {
      const isDown = f.metric && parseFloat(f.metric) < 0;
      insights.push({
        id: `ins_stat_${idx}_${datasetId}`,
        datasetId,
        title: isDown ? "Recent Period Decline Detected" : "Recent Period Growth Detected",
        category: isDown ? "risk" : "trend",
        finding: f.summary,
        supportingEvidence: `Period comparison derived from chronological monthly sums.`,
        businessImpact: isDown
          ? "Sustained decline could impact quarterly targets if left unaddressed."
          : "Positive momentum indicates an opportunity to review what drove recent performance.",
        confidence: "Medium",
        recommendedAction: isDown
          ? "Compare the latest month against the prior month by region and product to isolate the primary driver."
          : "Verify whether recent growth is broad-based or driven by one-off large transactions.",
        limitation: "Partial months or seasonal cycles can exaggerate month-over-month swings.",
        status: "new",
        includeInDeck: true,
        createdAt: now,
        source: "statistical",
      });
    } else if (f.type === "correlation") {
      insights.push({
        id: `ins_stat_${idx}_${datasetId}`,
        datasetId,
        title: "Statistical Association Identified",
        category: "correlation",
        finding: f.summary,
        supportingEvidence: `Two-tailed Student-t approximation p-value = ${f.pValue?.toFixed(4) ?? "N/A"}.`,
        businessImpact: "Highlights variables that co-move reliably enough to monitor together.",
        confidence: f.pValue !== undefined && f.pValue < 0.05 ? "High" : "Low",
        recommendedAction: "Use a scatter plot to check for outliers or nonlinear effects before relying on this relationship in forecasts.",
        limitation: "Correlation does not establish causation; confounding variables may explain both movements.",
        status: "new",
        includeInDeck: true,
        createdAt: now,
        pValue: f.pValue,
        source: "statistical",
      });
    } else if (f.type === "anomaly") {
      insights.push({
        id: `ins_stat_${idx}_${datasetId}`,
        datasetId,
        title: "Extreme Outlier Values Present",
        category: "anomaly",
        finding: f.summary,
        supportingEvidence: `Standardized Z-score check across all non-null observations.`,
        businessImpact: "Extreme transactions can skew arithmetic averages and mask typical customer behavior.",
        confidence: "High",
        recommendedAction: "Review flagged records in the Preprocessing Studio to verify whether they are genuine enterprise deals or data-entry errors.",
        limitation: "Skewed distributions naturally produce higher Z-scores on the upper tail.",
        status: "new",
        includeInDeck: true,
        createdAt: now,
        source: "statistical",
      });
    }
  });

  if (insights.length === 0) {
    insights.push({
      id: `ins_stat_q_${datasetId}`,
      datasetId,
      title: "Dataset Baseline Quality Verified",
      category: "segment",
      finding: `Dataset contains ${rows.length} rows and ${profile.columnCount} columns with a ${profile.quality.overallScore}/100 quality score.`,
      supportingEvidence: `Completeness ${profile.quality.completenessScore}/100, Uniqueness ${profile.quality.uniquenessScore}/100.`,
      businessImpact: "Higher baseline quality reduces the risk of misleading KPI calculations.",
      confidence: "High",
      recommendedAction: "Review any pending cleaning proposals before finalizing executive reports.",
      limitation: "Run AI-assisted insight generation for richer domain commentary.",
      status: "new",
      includeInDeck: true,
      createdAt: now,
      source: "statistical",
    });
  }

  return insights;
}
