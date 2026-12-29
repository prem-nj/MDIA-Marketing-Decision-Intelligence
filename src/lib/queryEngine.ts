import {
  DataRow,
  DatasetProfile,
  QueryFilter,
  QueryPlan,
  QueryResult,
} from "../types/datapilot";
import {
  buildHistogram,
  computeMean,
  computeStdDev,
  pearsonCorrelation,
  quantile,
  tryParseDate,
  tryParseNumber,
} from "./dataEngine";

function getColumnUnit(name: string, profile: DatasetProfile): string {
  const lower = name.toLowerCase();
  const col = profile.columns.find((c) => c.name === name);
  if (col?.type === "currency" || /revenue|sales|expense|cost|profit|spend|price|ltv/.test(lower)) {
    return "$";
  }
  if (col?.type === "percentage" || /pct|percent|rate|margin|discount/.test(lower)) {
    return "%";
  }
  return "";
}

export function formatMetricValue(val: number, unit?: string): string {
  if (!Number.isFinite(val)) return "—";
  if (unit === "$") {
    if (Math.abs(val) >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
    if (Math.abs(val) >= 10_000) return `$${Math.round(val).toLocaleString()}`;
    return `$${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  if (unit === "%") return `${val.toFixed(1)}%`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (Number.isInteger(val)) return val.toLocaleString();
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function applyFilters(rows: DataRow[], filters: QueryFilter[] | undefined, validCols: Set<string>): DataRow[] {
  if (!filters || filters.length === 0) return rows;
  return rows.filter((row) =>
    filters.every((f) => {
      if (!validCols.has(f.column)) return true;
      const raw = row[f.column];
      const strVal = raw === null || raw === undefined ? "" : String(raw).trim();
      const targetStr = String(f.value).trim();
      const numVal = tryParseNumber(raw);
      const targetNum = tryParseNumber(targetStr);

      switch (f.operator) {
        case "eq":
          return strVal.toLowerCase() === targetStr.toLowerCase();
        case "neq":
          return strVal.toLowerCase() !== targetStr.toLowerCase();
        case "contains":
          return strVal.toLowerCase().includes(targetStr.toLowerCase());
        case "gt":
          return numVal !== null && targetNum !== null && numVal > targetNum;
        case "gte":
          return numVal !== null && targetNum !== null && numVal >= targetNum;
        case "lt":
          return numVal !== null && targetNum !== null && numVal < targetNum;
        case "lte":
          return numVal !== null && targetNum !== null && numVal <= targetNum;
        default:
          return true;
      }
    })
  );
}

function formatDateGrain(raw: unknown, grain: QueryPlan["dateGrain"]): string | null {
  const d = tryParseDate(raw as string);
  if (!d) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  switch (grain) {
    case "year":
      return String(d.getFullYear());
    case "quarter":
      return `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}`;
    case "day":
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    case "month":
    default:
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
}

function aggregateValues(nums: number[], agg: QueryPlan["aggregation"]): number {
  if (nums.length === 0) return 0;
  switch (agg) {
    case "sum":
      return nums.reduce((a, b) => a + b, 0);
    case "avg":
      return computeMean(nums);
    case "median":
      return quantile([...nums].sort((a, b) => a - b), 0.5);
    case "min":
      return Math.min(...nums);
    case "max":
      return Math.max(...nums);
    case "count":
      return nums.length;
    default:
      return nums.reduce((a, b) => a + b, 0);
  }
}

export function executeQueryPlan(
  rawPlan: QueryPlan,
  rows: DataRow[],
  profile: DatasetProfile
): QueryResult {
  const validCols = new Set(profile.columns.map((c) => c.name));
  const fallbackMetric =
    profile.potentialTargetColumn || profile.numericColumns[0] || profile.columns[0]?.name;
  const fallbackGroup =
    profile.categoricalColumns[0] || profile.dateColumns[0] || profile.columns[0]?.name;

  // Strictly validate column references against actual schema
  const metricCol = rawPlan.metric && validCols.has(rawPlan.metric) ? rawPlan.metric : fallbackMetric;
  const secondaryCol =
    rawPlan.secondaryMetric && validCols.has(rawPlan.secondaryMetric)
      ? rawPlan.secondaryMetric
      : undefined;
  const groupCol =
    rawPlan.groupBy && validCols.has(rawPlan.groupBy) ? rawPlan.groupBy : undefined;
  const numCol =
    rawPlan.numerator && validCols.has(rawPlan.numerator) ? rawPlan.numerator : metricCol;
  const denCol =
    rawPlan.denominator && validCols.has(rawPlan.denominator) ? rawPlan.denominator : undefined;

  const filtered = applyFilters(rows, rawPlan.filters, validCols);
  const unit = rawPlan.aggregation === "ratio" ? "%" : getColumnUnit(metricCol, profile);

  // Case 1: Correlation / Scatter between two numeric columns
  if (rawPlan.intent === "correlation" || rawPlan.chartType === "scatter") {
    const xCol = profile.numericColumns.includes(metricCol)
      ? metricCol
      : profile.numericColumns[0] || metricCol;
    const yCol =
      secondaryCol && profile.numericColumns.includes(secondaryCol) && secondaryCol !== xCol
        ? secondaryCol
        : profile.numericColumns.find((c) => c !== xCol) || xCol;

    const points: Array<Record<string, string | number | null>> = [];
    const xs: number[] = [];
    const ys: number[] = [];
    filtered.forEach((r, idx) => {
      const x = tryParseNumber(r[xCol]);
      const y = tryParseNumber(r[yCol]);
      if (x !== null && y !== null) {
        xs.push(x);
        ys.push(y);
        if (points.length < 300) {
          points.push({ label: `Row ${idx + 1}`, [xCol]: Number(x.toFixed(2)), [yCol]: Number(y.toFixed(2)) });
        }
      }
    });
    const { r, pValue } = pearsonCorrelation(xs, ys);

    return {
      plan: { ...rawPlan, metric: xCol, secondaryMetric: yCol, chartType: "scatter" },
      rows: points,
      xKey: xCol,
      yKey: yCol,
      xLabel: xCol,
      yLabel: yCol,
      unit: getColumnUnit(yCol, profile),
      headlineValue: r,
      headlineFormatted: `r = ${r.toFixed(3)}`,
      executionSummary: `Computed Pearson correlation between "${xCol}" and "${yCol}" across ${xs.length} paired numeric records.`,
      columnsUsed: [xCol, yCol],
      stats: {
        pearsonR: Number(r.toFixed(4)),
        pValue: Number(pValue.toFixed(5)),
        sampleSize: xs.length,
        statisticallySignificantAt005: pValue < 0.05 && xs.length >= 10 ? "Yes" : "No",
      },
    };
  }

  // Case 2: Distribution / Histogram
  if (rawPlan.intent === "distribution" || rawPlan.chartType === "histogram") {
    const nums = filtered.map((r) => tryParseNumber(r[metricCol])).filter((n): n is number => n !== null);
    const bins = buildHistogram(nums, 10);
    const mean = computeMean(nums);
    const med = quantile([...nums].sort((a, b) => a - b), 0.5);
    return {
      plan: { ...rawPlan, metric: metricCol, chartType: "histogram" },
      rows: bins.map((b) => ({ label: b.label, value: b.count })),
      xKey: "label",
      yKey: "value",
      xLabel: metricCol,
      yLabel: "Count",
      headlineValue: mean,
      headlineFormatted: `Avg ${formatMetricValue(mean, unit)}`,
      executionSummary: `Built 10-bin frequency histogram of "${metricCol}" over ${nums.length} valid numeric records.`,
      columnsUsed: [metricCol],
      stats: {
        count: nums.length,
        mean: Number(mean.toFixed(2)),
        median: Number(med.toFixed(2)),
        stdDev: Number(computeStdDev(nums, mean).toFixed(2)),
      },
    };
  }

  // Case 3: Anomaly detection
  if (rawPlan.intent === "anomaly") {
    const nums = filtered.map((r) => tryParseNumber(r[metricCol])).filter((n): n is number => n !== null);
    const mean = computeMean(nums);
    const std = computeStdDev(nums, mean) || 1;
    const idCol = profile.idColumns[0] || groupCol || fallbackGroup;
    const flagged = filtered
      .map((r, idx) => {
        const val = tryParseNumber(r[metricCol]);
        if (val === null) return null;
        const z = (val - mean) / std;
        if (Math.abs(z) < 2.0) return null;
        return {
          label: String(r[idCol] ?? `Row ${idx + 1}`),
          value: Number(val.toFixed(2)),
          zScore: Number(z.toFixed(2)),
        };
      })
      .filter((x): x is { label: string; value: number; zScore: number } => x !== null)
      .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
      .slice(0, 12);

    return {
      plan: { ...rawPlan, metric: metricCol, chartType: "bar" },
      rows: flagged,
      xKey: "label",
      yKey: "value",
      xLabel: idCol,
      yLabel: metricCol,
      unit,
      headlineValue: flagged.length,
      headlineFormatted: `${flagged.length} anomalies`,
      executionSummary: `Scanned ${nums.length} records in "${metricCol}" for |Z-score| ≥ 2.0 relative to mean ${formatMetricValue(mean, unit)}.`,
      columnsUsed: [metricCol, idCol],
      stats: { mean: Number(mean.toFixed(2)), stdDev: Number(std.toFixed(2)), anomaliesFound: flagged.length },
    };
  }

  // Case 4: Single KPI scalar (no groupBy)
  if (!groupCol || rawPlan.chartType === "kpi") {
    if (rawPlan.aggregation === "ratio" && denCol) {
      const nSum = filtered.reduce((s, r) => s + (tryParseNumber(r[numCol]) ?? 0), 0);
      const dSum = filtered.reduce((s, r) => s + (tryParseNumber(r[denCol]) ?? 0), 0);
      const pct = dSum > 0 ? (nSum / dSum) * 100 : 0;
      return {
        plan: { ...rawPlan, chartType: "kpi" },
        rows: [{ label: rawPlan.title, value: Number(pct.toFixed(2)) }],
        xKey: "label",
        yKey: "value",
        xLabel: "Metric",
        yLabel: rawPlan.title,
        unit: "%",
        headlineValue: pct,
        headlineFormatted: `${pct.toFixed(2)}%`,
        executionSummary: `Computed ratio sum("${numCol}") / sum("${denCol}") across ${filtered.length} rows.`,
        columnsUsed: [numCol, denCol],
        stats: { numeratorSum: Number(nSum.toFixed(2)), denominatorSum: Number(dSum.toFixed(2)) },
      };
    }

    if (rawPlan.aggregation === "count") {
      return {
        plan: { ...rawPlan, chartType: "kpi" },
        rows: [{ label: rawPlan.title, value: filtered.length }],
        xKey: "label",
        yKey: "value",
        xLabel: "Metric",
        yLabel: "Record Count",
        headlineValue: filtered.length,
        headlineFormatted: filtered.length.toLocaleString(),
        executionSummary: `Counted ${filtered.length} matching records.`,
        columnsUsed: rawPlan.filters?.map((f) => f.column) || [],
      };
    }

    const nums = filtered.map((r) => tryParseNumber(r[metricCol])).filter((n): n is number => n !== null);
    const val = aggregateValues(nums, rawPlan.aggregation);
    return {
      plan: { ...rawPlan, metric: metricCol, chartType: "kpi" },
      rows: [{ label: rawPlan.title, value: Number(val.toFixed(2)) }],
      xKey: "label",
      yKey: "value",
      xLabel: "Metric",
      yLabel: `${rawPlan.aggregation.toUpperCase()} of ${metricCol}`,
      unit,
      headlineValue: val,
      headlineFormatted: formatMetricValue(val, unit),
      executionSummary: `Calculated ${rawPlan.aggregation.toUpperCase()}("${metricCol}") across ${nums.length} valid records.`,
      columnsUsed: [metricCol],
      stats: { validRecords: nums.length, min: nums.length ? Math.min(...nums) : 0, max: nums.length ? Math.max(...nums) : 0 },
    };
  }

  // Case 5: Grouped Aggregation / Trend / Comparison / Ranking
  const isDateGroup = profile.dateColumns.includes(groupCol) || (rawPlan.dateGrain && rawPlan.dateGrain !== "none");
  const groups = new Map<string, { vals: number[]; numSum: number; denSum: number; distinct: Set<string>; count: number }>();

  filtered.forEach((r) => {
    let key: string | null = null;
    if (isDateGroup) {
      key = formatDateGrain(r[groupCol], rawPlan.dateGrain && rawPlan.dateGrain !== "none" ? rawPlan.dateGrain : "month");
    } else {
      const v = r[groupCol];
      key = v === null || v === undefined || String(v).trim() === "" ? "(Missing)" : String(v).trim();
    }
    if (!key) return;
    if (!groups.has(key)) {
      groups.set(key, { vals: [], numSum: 0, denSum: 0, distinct: new Set(), count: 0 });
    }
    const g = groups.get(key)!;
    g.count++;
    const v = tryParseNumber(r[metricCol]);
    if (v !== null) g.vals.push(v);
    if (rawPlan.aggregation === "ratio" && denCol) {
      g.numSum += tryParseNumber(r[numCol]) ?? 0;
      g.denSum += tryParseNumber(r[denCol]) ?? 0;
    }
    if (rawPlan.aggregation === "count_distinct") {
      g.distinct.add(String(r[metricCol] ?? ""));
    }
  });

  let outRows = Array.from(groups.entries()).map(([label, g]) => {
    let value = 0;
    if (rawPlan.aggregation === "count") value = g.count;
    else if (rawPlan.aggregation === "count_distinct") value = g.distinct.size;
    else if (rawPlan.aggregation === "ratio" && denCol) value = g.denSum > 0 ? (g.numSum / g.denSum) * 100 : 0;
    else value = aggregateValues(g.vals, rawPlan.aggregation);
    return {
      label,
      value: Number(value.toFixed(2)),
      records: g.count,
    };
  });

  // Sort deterministically
  const sortBy = isDateGroup ? "label" : rawPlan.sortBy || "value";
  const sortOrder = isDateGroup ? "asc" : rawPlan.sortOrder || "desc";
  outRows.sort((a, b) => {
    if (sortBy === "label") {
      return sortOrder === "asc"
        ? a.label.localeCompare(b.label)
        : b.label.localeCompare(a.label);
    }
    return sortOrder === "asc" ? a.value - b.value : b.value - a.value;
  });

  if (rawPlan.limit && rawPlan.limit > 0) {
    outRows = outRows.slice(0, rawPlan.limit);
  }

  const totalOrTop = outRows[0];
  const headline =
    isDateGroup && outRows.length >= 2
      ? `${outRows[outRows.length - 1].label}: ${formatMetricValue(outRows[outRows.length - 1].value, unit)}`
      : totalOrTop
      ? `${totalOrTop.label}: ${formatMetricValue(totalOrTop.value, unit)}`
      : "No data";

  return {
    plan: { ...rawPlan, groupBy: groupCol, metric: metricCol },
    rows: outRows,
    xKey: "label",
    yKey: "value",
    xLabel: groupCol,
    yLabel:
      rawPlan.aggregation === "count"
        ? "Record Count"
        : rawPlan.aggregation === "ratio"
        ? `${numCol} / ${denCol} (%)`
        : `${rawPlan.aggregation.toUpperCase()} ${metricCol}`,
    unit,
    headlineValue: totalOrTop?.value,
    headlineFormatted: headline,
    executionSummary: `Filtered ${filtered.length} rows, grouped by "${groupCol}"${
      isDateGroup ? ` (${rawPlan.dateGrain || "month"})` : ""
    }, aggregated ${rawPlan.aggregation.toUpperCase()}${
      rawPlan.aggregation === "count" ? "" : `("${metricCol}")`
    }, sorted ${sortBy} ${sortOrder}${rawPlan.limit ? `, top ${rawPlan.limit}` : ""}.`,
    columnsUsed: [groupCol, ...(rawPlan.aggregation === "count" ? [] : [metricCol])],
    stats: {
      groupsReturned: outRows.length,
      totalFilteredRows: filtered.length,
      topGroup: totalOrTop?.label ?? null,
      topValue: totalOrTop?.value ?? null,
    },
  };
}

// Local deterministic planner fallback when Gemini API key is unavailable or user is offline
export function buildLocalQueryPlan(question: string, profile: DatasetProfile): QueryPlan {
  const q = question.toLowerCase();
  const findCol = (candidates: string[]) =>
    candidates.find((c) => q.includes(c.toLowerCase()) || q.includes(c.toLowerCase().replace(/_/g, " ")));

  const matchedNum =
    findCol(profile.numericColumns) ||
    profile.numericColumns.find((c) => /profit/.test(c.toLowerCase()) && q.includes("profit")) ||
    profile.numericColumns.find((c) => /revenue|sales/.test(c.toLowerCase()) && /revenue|sales/.test(q)) ||
    profile.potentialTargetColumn ||
    profile.numericColumns[0];

  const matchedCat =
    findCol(profile.categoricalColumns) ||
    profile.categoricalColumns.find((c) => /product/.test(c.toLowerCase()) && q.includes("product")) ||
    profile.categoricalColumns.find((c) => /region/.test(c.toLowerCase()) && q.includes("region")) ||
    profile.categoricalColumns.find((c) => /customer/.test(c.toLowerCase()) && q.includes("customer")) ||
    profile.categoricalColumns.find((c) => /category/.test(c.toLowerCase()) && q.includes("category")) ||
    profile.categoricalColumns.find((c) => /channel/.test(c.toLowerCase()) && q.includes("channel")) ||
    profile.categoricalColumns[0];

  const dateCol = profile.dateColumns[0];
  const agg: QueryPlan["aggregation"] = /average|avg|mean/.test(q)
    ? "avg"
    : /median/.test(q)
    ? "median"
    : /count|how many/.test(q)
    ? "count"
    : /max|highest single/.test(q)
    ? "max"
    : /min|lowest single/.test(q)
    ? "min"
    : "sum";

  const topMatch = q.match(/top\s+(\d+|five|three|ten)/);
  const wordNum: Record<string, number> = { three: 3, five: 5, ten: 10 };
  const limit = topMatch ? wordNum[topMatch[1]] || Number(topMatch[1]) || 5 : 0;

  if (/correlat|relationship|versus| vs /.test(q) && profile.numericColumns.length >= 2) {
    const colA = matchedNum;
    const colB =
      profile.numericColumns.find((c) => c !== colA && q.includes(c.toLowerCase())) ||
      profile.numericColumns.find((c) => c !== colA)!;
    return {
      intent: "correlation",
      title: `${colA} vs ${colB}`,
      reasoning: `Examining linear relationship between ${colA} and ${colB}.`,
      metric: colA,
      secondaryMetric: colB,
      aggregation: "sum",
      chartType: "scatter",
      followUpSuggestions: [
        `Show monthly trend of ${colA}`,
        `Identify anomalies in ${colA}`,
        `Break down ${colA} by ${matchedCat || "segment"}`,
      ],
    };
  }

  if (/anomal|unusual|outlier/.test(q)) {
    return {
      intent: "anomaly",
      title: `Anomalies in ${matchedNum}`,
      reasoning: `Flagging observations in ${matchedNum} with |Z-score| ≥ 2.0.`,
      metric: matchedNum,
      groupBy: profile.idColumns[0] || matchedCat,
      aggregation: "sum",
      chartType: "bar",
      followUpSuggestions: [
        `Show distribution of ${matchedNum}`,
        `Which ${matchedCat || "segment"} has the highest ${matchedNum}?`,
        `Show monthly ${matchedNum} trend`,
      ],
    };
  }

  if (/distribut|histogram|spread/.test(q)) {
    return {
      intent: "distribution",
      title: `Distribution of ${matchedNum}`,
      reasoning: `Plotting frequency distribution bins for ${matchedNum}.`,
      metric: matchedNum,
      aggregation: "count",
      chartType: "histogram",
      followUpSuggestions: [
        `Show anomalies in ${matchedNum}`,
        `Compare ${matchedNum} by ${matchedCat || "segment"}`,
        `What is the average ${matchedNum}?`,
      ],
    };
  }

  if (/trend|monthly|over time|quarter|2025|2026|year/.test(q) && dateCol) {
    const grain = /quarter/.test(q) ? "quarter" : /year|2025.*2026/.test(q) ? "year" : "month";
    return {
      intent: "trend",
      title: `${matchedNum} by ${grain}`,
      reasoning: `Grouping ${matchedNum} chronologically by ${grain}.`,
      groupBy: dateCol,
      dateGrain: grain,
      metric: matchedNum,
      aggregation: agg,
      chartType: grain === "year" ? "bar" : "area",
      sortBy: "label",
      sortOrder: "asc",
      followUpSuggestions: [
        `Which ${matchedCat || "segment"} drives the most ${matchedNum}?`,
        `Show top 5 ${matchedCat || "segments"} by ${matchedNum}`,
        `Identify unusual patterns in ${matchedNum}`,
      ],
    };
  }

  if (/total|overall/.test(q) && !/by |which |top |compare /.test(q)) {
    return {
      intent: "kpi",
      title: `Total ${matchedNum}`,
      reasoning: `Computing overall ${agg} for ${matchedNum}.`,
      metric: matchedNum,
      aggregation: agg,
      chartType: "kpi",
      followUpSuggestions: [
        `Show monthly ${matchedNum} trend`,
        `Compare ${matchedNum} by ${matchedCat || "segment"}`,
        `Show correlations with ${matchedNum}`,
      ],
    };
  }

  const lowest = /lowest|worst|bottom|least/.test(q);
  return {
    intent: limit > 0 ? "ranking" : "comparison",
    title: `${limit > 0 ? `Top ${limit} ` : ""}${matchedNum} by ${matchedCat || "segment"}`,
    reasoning: `Aggregating ${matchedNum} grouped by ${matchedCat || "segment"}.`,
    groupBy: matchedCat,
    metric: matchedNum,
    aggregation: agg,
    sortBy: "value",
    sortOrder: lowest ? "asc" : "desc",
    limit,
    chartType: /share|mix|portion/.test(q) ? "donut" : "bar",
    followUpSuggestions: [
      dateCol ? `Show monthly ${matchedNum} trend` : `Show distribution of ${matchedNum}`,
      `Which ${matchedCat || "segment"} has the lowest ${matchedNum}?`,
      `Identify anomalies in ${matchedNum}`,
    ],
  };
}
