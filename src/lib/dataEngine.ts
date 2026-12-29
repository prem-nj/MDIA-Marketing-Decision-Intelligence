import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  CategoryFrequency,
  CellValue,
  ColumnProfile,
  ColumnType,
  CorrelationPair,
  DataRow,
  DatasetProfile,
  HistogramBin,
  QualityBreakdown,
} from "../types/datapilot";

// ─────────────────────── Value Parsing Helpers ───────────────────────

export function isMissing(val: CellValue): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === "number") return Number.isNaN(val);
  const s = String(val).trim();
  return s === "" || s.toLowerCase() === "null" || s.toLowerCase() === "n/a" || s.toLowerCase() === "na" || s.toLowerCase() === "nan" || s === "-";
}

export function tryParseCurrency(val: CellValue): number | null {
  if (isMissing(val)) return null;
  if (typeof val === "number") return val;
  const s = String(val).trim();
  if (/^[$€£₹]\s*-?[\d,]+(\.\d+)?$/.test(s) || /^-?[$€£₹]\s*[\d,]+(\.\d+)?$/.test(s)) {
    const num = Number(s.replace(/[$€£₹,\s]/g, ""));
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function tryParsePercentage(val: CellValue): number | null {
  if (isMissing(val)) return null;
  if (typeof val === "number") return val;
  const s = String(val).trim();
  if (/^-?[\d,]+(\.\d+)?\s*%$/.test(s)) {
    const num = Number(s.replace(/[%,\s]/g, ""));
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function tryParseNumber(val: CellValue): number | null {
  if (isMissing(val)) return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const s = String(val).trim();
  if (s === "") return null;
  // Clean plain currency / percent / commas when extracting numeric metric
  const cleaned = s.replace(/^[$€£₹]\s*/, "").replace(/%$/, "").replace(/,/g, "").trim();
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function tryParseBoolean(val: CellValue): boolean | null {
  if (isMissing(val)) return null;
  if (typeof val === "boolean") return val;
  const s = String(val).trim().toLowerCase();
  if (["true", "yes", "y", "1", "checked", "active"].includes(s)) return true;
  if (["false", "no", "n", "0", "unchecked", "inactive"].includes(s)) return false;
  return null;
}

export function tryParseDate(val: CellValue): Date | null {
  if (isMissing(val)) return null;
  if (typeof val === "number") return null; // avoid misclassifying numbers as dates
  const s = String(val).trim();
  if (s.length < 6 || s.length > 32) return null;
  // Strict date patterns
  if (
    !/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s) &&
    !/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(s) &&
    !/^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}$/.test(s)
  ) {
    return null;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  if (year < 1900 || year > 2100) return null;
  return d;
}

export function toIsoDate(val: CellValue): string | null {
  const d = tryParseDate(val);
  if (!d) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function detectDateFormat(val: string): string {
  const s = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return "YYYY-MM-DD";
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return "MM/DD/YYYY";
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(s)) return "YYYY/MM/DD";
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return "DD-MM-YYYY";
  return "Other";
}

// ─────────────────────── File Upload Parsing ───────────────────────

export async function parseUploadedFile(file: File): Promise<{
  rows: DataRow[];
  sourceType: "csv" | "xlsx" | "json";
}> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error("File exceeds the 15 MB client processing limit.");
  }

  if (ext === "csv" || ext === "tsv") {
    const text = await file.text();
    const parsed = Papa.parse<DataRow>(text, {
      header: true,
      dynamicTyping: false,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });
    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`Could not parse CSV file: ${parsed.errors[0].message}`);
    }
    return { rows: sanitizeRows(parsed.data), sourceType: "csv" };
  }

  if (ext === "xlsx" || ext === "xls") {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error("Excel workbook contains no sheets.");
    const sheet = wb.Sheets[firstSheet];
    const json = XLSX.utils.sheet_to_json<DataRow>(sheet, { defval: null });
    return { rows: sanitizeRows(json), sourceType: "xlsx" };
  }

  if (ext === "json") {
    const text = await file.text();
    const raw = JSON.parse(text);
    const arr = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object" && Array.isArray((raw as { data?: unknown }).data)
      ? (raw as { data: DataRow[] }).data
      : [raw];
    return { rows: sanitizeRows(arr as DataRow[]), sourceType: "json" };
  }

  throw new Error("Unsupported file format. Please upload CSV, XLSX, or JSON.");
}

function sanitizeRows(rawRows: DataRow[]): DataRow[] {
  if (!rawRows || rawRows.length === 0) {
    throw new Error("The uploaded file contains no data rows.");
  }
  // Collect normalized headers and strip prototype-pollution keys
  const banned = new Set(["__proto__", "constructor", "prototype"]);
  const keys = Array.from(
    rawRows.reduce((set, row) => {
      if (row && typeof row === "object") {
        Object.keys(row).forEach((k) => {
          if (!banned.has(k) && k.trim() !== "") set.add(k.trim());
        });
      }
      return set;
    }, new Set<string>())
  );

  return rawRows.slice(0, 25000).map((r) => {
    const out: DataRow = {};
    keys.forEach((k) => {
      const v = r[k];
      if (v === undefined || v === null || v === "") {
        out[k] = null;
      } else if (typeof v === "object") {
        out[k] = JSON.stringify(v);
      } else {
        out[k] = v;
      }
    });
    return out;
  });
}

// ─────────────────────── Statistical Helpers ───────────────────────

export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeMean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function computeStdDev(nums: number[], mean: number): number {
  if (nums.length < 2) return 0;
  const variance = nums.reduce((sum, n) => sum + (n - mean) ** 2, 0) / (nums.length - 1);
  return Math.sqrt(variance);
}

export function computeSkewness(nums: number[], mean: number, stdDev: number): number {
  if (nums.length < 3 || stdDev === 0) return 0;
  const n = nums.length;
  const m3 = nums.reduce((sum, x) => sum + ((x - mean) / stdDev) ** 3, 0);
  return (n / ((n - 1) * (n - 2))) * m3;
}

export function buildHistogram(nums: number[], binCount = 10): HistogramBin[] {
  if (nums.length === 0) return [];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (min === max) {
    return [{ label: formatCompactNum(min), count: nums.length, start: min, end: max }];
  }
  const step = (max - min) / binCount;
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => {
    const start = min + i * step;
    const end = i === binCount - 1 ? max : min + (i + 1) * step;
    return {
      label: `${formatCompactNum(start)}–${formatCompactNum(end)}`,
      count: 0,
      start,
      end,
    };
  });
  nums.forEach((n) => {
    const idx = Math.min(binCount - 1, Math.floor((n - min) / step));
    bins[idx].count += 1;
  });
  return bins;
}

export function formatCompactNum(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Math.abs(n) >= 100) return Math.round(n).toLocaleString();
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}

// Levenshtein distance for spelling variant detection
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

// Regularized incomplete gamma/normal CDF approximation for two-tailed t-test p-value
function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function twoTailedCorrelationPValue(r: number, n: number): number {
  if (n <= 2) return 1;
  if (Math.abs(r) >= 0.999999) return 0;
  // Fisher z-transform approximation (accurate for n >= 10)
  const t = Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r));
  // For large df, t ~ normal; for moderate df, apply Cornish-Fisher correction
  const df = n - 2;
  const z = t * (1 - 1 / (4 * df)) / Math.sqrt(1 + (t * t) / (2 * df));
  const p = 1 - erf(z / Math.SQRT2);
  return Math.max(0, Math.min(1, p));
}

export function pearsonCorrelation(xs: number[], ys: number[]): { r: number; pValue: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return { r: 0, pValue: 1 };
  const meanX = computeMean(xs);
  const meanY = computeMean(ys);
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return { r: 0, pValue: 1 };
  const r = num / den;
  return { r, pValue: twoTailedCorrelationPValue(r, n) };
}

// ─────────────────────── Main Profiler ───────────────────────

export function profileDataset(rows: DataRow[]): DatasetProfile {
  if (!rows || rows.length === 0) {
    return {
      rowCount: 0,
      columnCount: 0,
      missingCellCount: 0,
      missingPct: 0,
      exactDuplicateCount: 0,
      exactDuplicateRowIndices: [],
      duplicatePct: 0,
      duplicateIdCount: 0,
      duplicateIdValues: [],
      potentialDuplicateTxCount: 0,
      outlierCellCount: 0,
      numericColumns: [],
      categoricalColumns: [],
      dateColumns: [],
      booleanColumns: [],
      idColumns: [],
      columns: [],
      correlations: [],
      quality: {
        overallScore: 0,
        completenessScore: 0,
        completenessWeight: 0.35,
        uniquenessScore: 0,
        uniquenessWeight: 0.25,
        consistencyScore: 0,
        consistencyWeight: 0.2,
        outlierScore: 0,
        outlierWeight: 0.2,
        methodology: "No data rows available to score.",
      },
    };
  }

  const colNames = Object.keys(rows[0]);
  const rowCount = rows.length;
  const columnCount = colNames.length;

  // Exact duplicate rows
  const seenRowHashes = new Set<string>();
  const exactDuplicateRowIndices: number[] = [];
  rows.forEach((row, idx) => {
    const sig = JSON.stringify(colNames.map((c) => row[c] ?? null));
    if (seenRowHashes.has(sig)) {
      exactDuplicateRowIndices.push(idx);
    } else {
      seenRowHashes.add(sig);
    }
  });

  const columns: ColumnProfile[] = [];
  let totalMissingCells = 0;
  let totalOutlierCells = 0;
  let totalInconsistencyCells = 0;

  for (const name of colNames) {
    const values = rows.map((r) => r[name]);
    const nonNull = values.filter((v) => !isMissing(v));
    const missingCount = rowCount - nonNull.length;
    totalMissingCells += missingCount;

    const strValues = nonNull.map((v) => String(v));
    const uniqueSet = new Set(strValues);
    const uniqueCount = uniqueSet.size;
    const sampleValues = Array.from(uniqueSet).slice(0, 6);

    // Count type matches
    let currencyHits = 0;
    let percentHits = 0;
    let plainNumHits = 0;
    let boolHits = 0;
    let dateHits = 0;
    const dateFormats = new Set<string>();

    nonNull.forEach((v) => {
      if (tryParseCurrency(v) !== null) currencyHits++;
      else if (tryParsePercentage(v) !== null) percentHits++;
      if (tryParseNumber(v) !== null) plainNumHits++;
      if (tryParseBoolean(v) !== null) boolHits++;
      if (tryParseDate(v) !== null) {
        dateHits++;
        dateFormats.add(detectDateFormat(String(v)));
      }
    });

    const nValid = Math.max(1, nonNull.length);
    const nameLower = name.toLowerCase();
    const looksLikeId =
      /(^|_)id$|order_id|customer_id|campaign_id|tx_id|uuid|sku|code/.test(nameLower) &&
      uniqueCount >= rowCount * 0.75;

    let type: ColumnType = "text";
    if (looksLikeId) {
      type = "id";
    } else if (dateHits / nValid >= 0.75) {
      type = "date";
    } else if (currencyHits >= Math.max(2, nValid * 0.15) && plainNumHits / nValid >= 0.8) {
      type = "currency";
    } else if (percentHits >= Math.max(2, nValid * 0.15) && plainNumHits / nValid >= 0.8) {
      type = "percentage";
    } else if (boolHits / nValid >= 0.85 && uniqueCount <= 5) {
      type = "boolean";
    } else if (plainNumHits / nValid >= 0.8) {
      type = "number";
    } else if (uniqueCount <= Math.min(30, Math.max(6, rowCount * 0.35))) {
      type = "categorical";
    }

    const role: ColumnProfile["role"] =
      type === "id"
        ? "identifier"
        : type === "date"
        ? "date"
        : type === "boolean"
        ? "boolean"
        : type === "number" || type === "currency" || type === "percentage"
        ? "metric"
        : "dimension";

    const profile: ColumnProfile = {
      name,
      type,
      role,
      totalCount: rowCount,
      nonNullCount: nonNull.length,
      missingCount,
      missingPct: (missingCount / rowCount) * 100,
      uniqueCount,
      sampleValues,
      currencyCount: currencyHits,
      percentCount: percentHits,
      dateFormatVariants: dateFormats.size > 0 ? Array.from(dateFormats) : undefined,
    };

    if (role === "metric") {
      const nums = nonNull.map(tryParseNumber).filter((x): x is number => x !== null);
      const sorted = [...nums].sort((a, b) => a - b);
      const mean = computeMean(nums);
      const stdDev = computeStdDev(nums, mean);
      const q1 = quantile(sorted, 0.25);
      const median = quantile(sorted, 0.5);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      const iqrLower = q1 - 1.5 * iqr;
      const iqrUpper = q3 + 1.5 * iqr;
      const iqrOutlierCount = nums.filter((x) => x < iqrLower || x > iqrUpper).length;
      const zScoreOutlierCount =
        stdDev > 0 ? nums.filter((x) => Math.abs((x - mean) / stdDev) > 3).length : 0;

      totalOutlierCells += iqrOutlierCount;
      if (type === "currency") totalInconsistencyCells += currencyHits;
      if (type === "percentage") totalInconsistencyCells += percentHits;

      profile.min = sorted[0];
      profile.q1 = q1;
      profile.median = median;
      profile.mean = mean;
      profile.q3 = q3;
      profile.max = sorted[sorted.length - 1];
      profile.stdDev = stdDev;
      profile.skewness = computeSkewness(nums, mean, stdDev);
      profile.iqrLower = iqrLower;
      profile.iqrUpper = iqrUpper;
      profile.iqrOutlierCount = iqrOutlierCount;
      profile.zScoreOutlierCount = zScoreOutlierCount;
      profile.histogram = buildHistogram(nums, 8);
    }

    if (type === "date" && dateFormats.size > 1) {
      totalInconsistencyCells += Math.round(nonNull.length * 0.15);
    }

    if (type === "categorical" || type === "boolean" || type === "text") {
      const freq = new Map<string, number>();
      let whitespaceIssues = 0;
      const lowerGroups = new Map<string, Set<string>>();

      strValues.forEach((s) => {
        freq.set(s, (freq.get(s) || 0) + 1);
        if (s !== s.trim() || /\s{2,}/.test(s)) whitespaceIssues++;
        const lk = s.trim().toLowerCase();
        if (!lowerGroups.has(lk)) lowerGroups.set(lk, new Set());
        lowerGroups.get(lk)!.add(s.trim());
      });

      let casingIssues = 0;
      lowerGroups.forEach((variants) => {
        if (variants.size > 1) casingIssues++;
      });

      // Fuzzy spelling variants for categorical columns
      const spellingVariants: Array<{ canonical: string; variants: string[]; count: number }> = [];
      if (type === "categorical") {
        const canonicalCounts = new Map<string, number>();
        strValues.forEach((s) => {
          const t = s.trim().toLowerCase();
          canonicalCounts.set(t, (canonicalCounts.get(t) || 0) + 1);
        });
        const sortedNorm = Array.from(canonicalCounts.entries()).sort((a, b) => b[1] - a[1]);
        const claimed = new Set<string>();
        for (let i = 0; i < Math.min(sortedNorm.length, 25); i++) {
          const [base, baseCount] = sortedNorm[i];
          if (claimed.has(base) || base.length < 4) continue;
          const vars: string[] = [];
          let varCount = 0;
          for (let j = i + 1; j < sortedNorm.length; j++) {
            const [cand, candCount] = sortedNorm[j];
            if (claimed.has(cand) || candCount >= baseCount) continue;
            const dist = levenshtein(base, cand);
            if (dist === 1 || (base.length >= 7 && dist === 2)) {
              // Avoid false positives like "east" vs "west"
              if (base.length <= 4 && dist === 1 && base[0] !== cand[0]) continue;
              vars.push(cand);
              varCount += candCount;
              claimed.add(cand);
            }
          }
          if (vars.length > 0) {
            spellingVariants.push({ canonical: base, variants: vars, count: varCount });
          }
        }
      }

      const topValues: CategoryFrequency[] = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([value, count]) => ({
          value,
          count,
          percent: (count / Math.max(1, nonNull.length)) * 100,
        }));

      profile.topValues = topValues;
      profile.mode = topValues[0]?.value;
      profile.whitespaceIssueCount = whitespaceIssues;
      profile.casingIssueCount = casingIssues;
      profile.spellingVariants = spellingVariants;
      totalInconsistencyCells +=
        whitespaceIssues +
        casingIssues * 2 +
        spellingVariants.reduce((sum, s) => sum + s.count, 0);
    }

    columns.push(profile);
  }

  // Duplicate ID detection
  const idCol = columns.find((c) => c.type === "id");
  let duplicateIdCount = 0;
  let duplicateIdValues: string[] = [];
  if (idCol) {
    const idCounts = new Map<string, number>();
    rows.forEach((r) => {
      const v = r[idCol.name];
      if (!isMissing(v)) {
        const k = String(v).trim();
        idCounts.set(k, (idCounts.get(k) || 0) + 1);
      }
    });
    const dupes = Array.from(idCounts.entries()).filter(([, c]) => c > 1);
    duplicateIdValues = dupes.map(([k]) => k);
    duplicateIdCount = dupes.reduce((sum, [, c]) => sum + (c - 1), 0);
  }

  // Near-duplicate business transaction detection (date + primary metric + primary entity)
  const dateCol = columns.find((c) => c.type === "date");
  const primaryMetricCol = columns.find((c) => c.role === "metric");
  const entityCol = columns.find(
    (c) => c.type === "categorical" && /product|customer|campaign|channel|item/.test(c.name.toLowerCase())
  );
  let potentialDuplicateTxCount = 0;
  if (dateCol && primaryMetricCol && entityCol) {
    const txSeen = new Set<string>();
    rows.forEach((r, idx) => {
      if (exactDuplicateRowIndices.includes(idx)) return;
      const key = `${toIsoDate(r[dateCol.name]) || r[dateCol.name]}|${tryParseNumber(r[primaryMetricCol.name])}|${String(r[entityCol.name] ?? "").trim().toLowerCase()}`;
      if (txSeen.has(key)) potentialDuplicateTxCount++;
      else txSeen.add(key);
    });
  }

  // Correlation matrix across numeric columns
  const numericProfiles = columns.filter((c) => c.role === "metric").slice(0, 10);
  const correlations: CorrelationPair[] = [];
  for (let i = 0; i < numericProfiles.length; i++) {
    for (let j = i + 1; j < numericProfiles.length; j++) {
      const colA = numericProfiles[i].name;
      const colB = numericProfiles[j].name;
      const xs: number[] = [];
      const ys: number[] = [];
      rows.forEach((r) => {
        const x = tryParseNumber(r[colA]);
        const y = tryParseNumber(r[colB]);
        if (x !== null && y !== null) {
          xs.push(x);
          ys.push(y);
        }
      });
      const { r, pValue } = pearsonCorrelation(xs, ys);
      const absR = Math.abs(r);
      const strength =
        absR >= 0.7 ? "Strong" : absR >= 0.4 ? "Moderate" : absR >= 0.2 ? "Weak" : "Negligible";
      correlations.push({
        colA,
        colB,
        r: Number(r.toFixed(3)),
        pValue: Number(pValue.toFixed(5)),
        sampleSize: xs.length,
        significant: pValue < 0.05 && xs.length >= 10,
        strength,
      });
    }
  }
  correlations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  // Target variable heuristic
  const potentialTargetColumn =
    numericProfiles.find((c) => /revenue|sales|profit|conversions|roas|target/.test(c.name.toLowerCase()))
      ?.name || numericProfiles[0]?.name;

  // Transparent Data Quality Score Calculation
  const totalCells = Math.max(1, rowCount * columnCount);
  const missingPct = (totalMissingCells / totalCells) * 100;
  const duplicatePct = (exactDuplicateRowIndices.length / Math.max(1, rowCount)) * 100;
  const totalMetricCells = Math.max(1, rowCount * numericProfiles.length);

  const completenessScore = Math.max(0, Math.min(100, Math.round(100 - missingPct * 2.5)));
  const uniquenessScore = Math.max(
    0,
    Math.min(100, Math.round(100 - ((exactDuplicateRowIndices.length + duplicateIdCount) / Math.max(1, rowCount)) * 300))
  );
  const consistencyScore = Math.max(
    0,
    Math.min(100, Math.round(100 - (totalInconsistencyCells / totalCells) * 280))
  );
  const outlierScore = Math.max(
    0,
    Math.min(100, Math.round(100 - (totalOutlierCells / totalMetricCells) * 220))
  );

  const overallScore = Math.round(
    completenessScore * 0.35 +
      uniquenessScore * 0.25 +
      consistencyScore * 0.2 +
      outlierScore * 0.2
  );

  const quality: QualityBreakdown = {
    overallScore,
    completenessScore,
    completenessWeight: 0.35,
    uniquenessScore,
    uniquenessWeight: 0.25,
    consistencyScore,
    consistencyWeight: 0.2,
    outlierScore,
    outlierWeight: 0.2,
    methodology:
      "Weighted composite score: Completeness (35%, penalizes null/missing cells), Uniqueness (25%, penalizes exact duplicate rows and duplicate IDs), Format Consistency (20%, penalizes unparsed currency/percent strings, mixed date formats, whitespace, casing, and fuzzy spelling variants), and Outlier Stability (20%, measures IQR-flagged extreme values).",
  };

  return {
    rowCount,
    columnCount,
    missingCellCount: totalMissingCells,
    missingPct,
    exactDuplicateCount: exactDuplicateRowIndices.length,
    exactDuplicateRowIndices,
    duplicatePct,
    duplicateIdColumn: idCol?.name,
    duplicateIdCount,
    duplicateIdValues,
    potentialDuplicateTxCount,
    outlierCellCount: totalOutlierCells,
    numericColumns: columns.filter((c) => c.role === "metric").map((c) => c.name),
    categoricalColumns: columns.filter((c) => c.type === "categorical" || c.type === "text").map((c) => c.name),
    dateColumns: columns.filter((c) => c.type === "date").map((c) => c.name),
    booleanColumns: columns.filter((c) => c.type === "boolean").map((c) => c.name),
    idColumns: columns.filter((c) => c.type === "id").map((c) => c.name),
    potentialTargetColumn,
    columns,
    correlations,
    quality,
  };
}
