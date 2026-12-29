import {
  CellValue,
  CleaningMethod,
  CleaningProposal,
  DataRow,
  DatasetProfile,
  SampleChange,
} from "../types/datapilot";
import {
  computeMean,
  computeStdDev,
  isMissing,
  quantile,
  toIsoDate,
  tryParseBoolean,
  tryParseCurrency,
  tryParseDate,
  tryParseNumber,
  tryParsePercentage,
} from "./dataEngine";

function toTitleCase(s: string): string {
  return s
    .trim()
    .replace(/\s{2,}/g, " ")
    .split(" ")
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}

export function generateCleaningProposals(rows: DataRow[], profile: DatasetProfile): CleaningProposal[] {
  const proposals: CleaningProposal[] = [];
  let seq = 1;
  const nextId = () => `OP-${String(seq++).padStart(3, "0")}`;

  // 1. Type corrections: Currency, Percentage, Date, Boolean
  for (const col of profile.columns) {
    if (col.type === "currency" && (col.currencyCount || 0) > 0) {
      const sampleChanges: SampleChange[] = [];
      rows.forEach((r, idx) => {
        if (sampleChanges.length >= 6) return;
        const parsed = tryParseCurrency(r[col.name]);
        if (parsed !== null && typeof r[col.name] === "string") {
          sampleChanges.push({ rowIndex: idx + 1, before: String(r[col.name]), after: String(parsed) });
        }
      });
      proposals.push({
        id: nextId(),
        category: "type_correction",
        column: col.name,
        issueTitle: "Currency-formatted text values",
        issueDescription: `${col.currencyCount} cells contain currency symbols or commas stored as text, preventing numeric aggregation.`,
        affectedCount: col.currencyCount || 0,
        affectedPct: ((col.currencyCount || 0) / Math.max(1, rows.length)) * 100,
        sampleChanges,
        reason: "Converting formatted currency strings to floating-point numbers enables accurate sums, averages, scaling, and correlations.",
        expectedImpact: "Enables full statistical and chart operations on this column with zero data loss.",
        confidence: "High",
        recommendedMethod: "parse_currency",
        selectedMethod: "parse_currency",
        availableMethods: [
          { value: "parse_currency", label: "Parse to numeric", description: "Strip currency symbols and commas" },
        ],
        destructive: false,
        safeForBatch: true,
        status: "pending",
      });
    }

    if (col.type === "percentage" && (col.percentCount || 0) > 0) {
      const sampleChanges: SampleChange[] = [];
      rows.forEach((r, idx) => {
        if (sampleChanges.length >= 6) return;
        const parsed = tryParsePercentage(r[col.name]);
        if (parsed !== null && typeof r[col.name] === "string") {
          sampleChanges.push({ rowIndex: idx + 1, before: String(r[col.name]), after: String(parsed) });
        }
      });
      proposals.push({
        id: nextId(),
        category: "type_correction",
        column: col.name,
        issueTitle: "Percentage strings mixed with numbers",
        issueDescription: `${col.percentCount} cells include trailing '%' symbols stored as strings.`,
        affectedCount: col.percentCount || 0,
        affectedPct: ((col.percentCount || 0) / Math.max(1, rows.length)) * 100,
        sampleChanges,
        reason: "Normalizing percentage text into numeric values keeps all observations on the same numeric scale.",
        expectedImpact: "Eliminates type conflicts during KPI calculations and visualizations.",
        confidence: "High",
        recommendedMethod: "parse_percentage",
        selectedMethod: "parse_percentage",
        availableMethods: [
          { value: "parse_percentage", label: "Strip '%' to numeric", description: "Convert e.g. '12.5%' into 12.5" },
        ],
        destructive: false,
        safeForBatch: true,
        status: "pending",
      });
    }

    if (col.type === "date" && col.dateFormatVariants && col.dateFormatVariants.length > 1) {
      const sampleChanges: SampleChange[] = [];
      let nonIsoCount = 0;
      rows.forEach((r, idx) => {
        const raw = r[col.name];
        const iso = toIsoDate(raw);
        if (iso && String(raw).trim() !== iso) {
          nonIsoCount++;
          if (sampleChanges.length < 6) {
            sampleChanges.push({ rowIndex: idx + 1, before: String(raw), after: iso });
          }
        }
      });
      if (nonIsoCount > 0) {
        proposals.push({
          id: nextId(),
          category: "type_correction",
          column: col.name,
          issueTitle: "Inconsistent date formats",
          issueDescription: `Detected ${col.dateFormatVariants.length} date formats (${col.dateFormatVariants.join(", ")}).`,
          affectedCount: nonIsoCount,
          affectedPct: (nonIsoCount / Math.max(1, rows.length)) * 100,
          sampleChanges,
          reason: "Standardizing dates to ISO-8601 (YYYY-MM-DD) ensures reliable chronological sorting and time-series grouping.",
          expectedImpact: "Prevents broken monthly/quarterly trend lines and string-sorting errors.",
          confidence: "High",
          recommendedMethod: "parse_date_iso",
          selectedMethod: "parse_date_iso",
          availableMethods: [
            { value: "parse_date_iso", label: "Standardize to YYYY-MM-DD", description: "Convert all dates to ISO-8601" },
          ],
          destructive: false,
          safeForBatch: true,
          status: "pending",
        });
      }
    }

    if (col.type === "boolean") {
      const sampleChanges: SampleChange[] = [];
      let affected = 0;
      rows.forEach((r, idx) => {
        const b = tryParseBoolean(r[col.name]);
        if (b !== null && r[col.name] !== b) {
          affected++;
          if (sampleChanges.length < 6) {
            sampleChanges.push({ rowIndex: idx + 1, before: String(r[col.name]), after: String(b) });
          }
        }
      });
      if (affected > 0 && col.uniqueCount > 2) {
        proposals.push({
          id: nextId(),
          category: "type_correction",
          column: col.name,
          issueTitle: "Mixed boolean encodings",
          issueDescription: `${affected} records mix formats such as "Yes", "No", "true", or "false".`,
          affectedCount: affected,
          affectedPct: (affected / Math.max(1, rows.length)) * 100,
          sampleChanges,
          reason: "Unifying boolean representations prevents duplicate categories when grouping renewal or status flags.",
          expectedImpact: "Reduces distinct values to clean true/false booleans.",
          confidence: "High",
          recommendedMethod: "parse_boolean",
          selectedMethod: "parse_boolean",
          availableMethods: [
            { value: "parse_boolean", label: "Normalize to true/false", description: "Map Yes/Y/1/true -> true" },
          ],
          destructive: false,
          safeForBatch: true,
          status: "pending",
        });
      }
    }
  }

  // 2. Categorical whitespace, casing & fuzzy spelling inconsistencies
  for (const col of profile.columns) {
    if (col.type === "categorical" && ((col.whitespaceIssueCount || 0) > 0 || (col.casingIssueCount || 0) > 0)) {
      const sampleChanges: SampleChange[] = [];
      let affected = 0;
      rows.forEach((r, idx) => {
        const v = r[col.name];
        if (isMissing(v)) return;
        const orig = String(v);
        const normalized = toTitleCase(orig);
        if (orig !== normalized) {
          affected++;
          if (sampleChanges.length < 6) {
            sampleChanges.push({ rowIndex: idx + 1, before: `"${orig}"`, after: `"${normalized}"` });
          }
        }
      });
      if (affected > 0) {
        proposals.push({
          id: nextId(),
          category: "inconsistency",
          column: col.name,
          issueTitle: "Whitespace and capitalization drift",
          issueDescription: `${col.whitespaceIssueCount || 0} whitespace issues and ${col.casingIssueCount || 0} mixed-case groups fragment this category.`,
          affectedCount: affected,
          affectedPct: (affected / Math.max(1, rows.length)) * 100,
          sampleChanges,
          reason: "Trimming stray spaces and unifying capitalization merges identical segments (e.g., ' north ' and 'NORTH' -> 'North').",
          expectedImpact: "Improves group-by chart accuracy and prevents split totals.",
          confidence: "High",
          recommendedMethod: "trim_and_title_case",
          selectedMethod: "trim_and_title_case",
          availableMethods: [
            { value: "trim_and_title_case", label: "Trim & Title Case", description: "Clean spaces and unify casing" },
          ],
          destructive: false,
          safeForBatch: true,
          status: "pending",
        });
      }
    }

    if (col.spellingVariants && col.spellingVariants.length > 0) {
      const spellingMap: Record<string, string> = {};
      const sampleChanges: SampleChange[] = [];
      let affected = 0;
      col.spellingVariants.forEach((sv) => {
        sv.variants.forEach((v) => {
          spellingMap[v.toLowerCase()] = toTitleCase(sv.canonical);
        });
      });
      rows.forEach((r, idx) => {
        const v = r[col.name];
        if (isMissing(v)) return;
        const key = String(v).trim().toLowerCase();
        if (spellingMap[key]) {
          affected++;
          if (sampleChanges.length < 6) {
            sampleChanges.push({
              rowIndex: idx + 1,
              before: String(v),
              after: spellingMap[key],
              note: "Fuzzy match",
            });
          }
        }
      });
      if (affected > 0) {
        proposals.push({
          id: nextId(),
          category: "inconsistency",
          column: col.name,
          issueTitle: "Potential spelling variations detected",
          issueDescription: col.spellingVariants
            .map((sv) => `"${sv.variants.join(", ")}" looks similar to "${toTitleCase(sv.canonical)}"`)
            .join("; "),
          affectedCount: affected,
          affectedPct: (affected / Math.max(1, rows.length)) * 100,
          sampleChanges,
          reason: "Likely typos split real categories across separate bars in reporting.",
          expectedImpact: "Consolidates misspellings into their canonical label after your review.",
          confidence: "Medium",
          recommendedMethod: "merge_spelling_variants",
          selectedMethod: "merge_spelling_variants",
          availableMethods: [
            { value: "merge_spelling_variants", label: "Merge spelling variants", description: "Replace flagged typos with canonical values" },
          ],
          destructive: false,
          safeForBatch: false,
          status: "pending",
          customMeta: { spellingMap },
        });
      }
    }
  }

  // 3. Missing values (every column with nulls)
  for (const col of profile.columns) {
    if (col.missingCount === 0) continue;
    const isMetric = col.role === "metric";
    const skewed = isMetric && Math.abs(col.skewness || 0) > 0.7;
    const recommended: CleaningMethod = isMetric
      ? skewed
        ? "impute_median"
        : "impute_median"
      : "impute_mode";
    const replacementLabel = isMetric
      ? String(Number((col.median ?? col.mean ?? 0).toFixed(2)))
      : col.mode || "Unknown";

    const sampleChanges: SampleChange[] = [];
    rows.forEach((r, idx) => {
      if (sampleChanges.length >= 6) return;
      if (isMissing(r[col.name])) {
        sampleChanges.push({ rowIndex: idx + 1, before: "Missing (null)", after: replacementLabel });
      }
    });

    proposals.push({
      id: nextId(),
      category: "missing_values",
      column: col.name,
      issueTitle: "Missing values detected",
      issueDescription: `${col.missingCount} of ${rows.length} rows (${col.missingPct.toFixed(1)}%) are blank or null.`,
      affectedCount: col.missingCount,
      affectedPct: col.missingPct,
      sampleChanges,
      reason: isMetric
        ? skewed
          ? "This column is skewed, so the median is less sensitive to extreme values than the mean."
          : "Median imputation preserves the central tendency without introducing distortion from outliers."
        : "Mode imputation replaces missing category labels with the most frequent observed value.",
      expectedImpact: `Restores 100% completeness in "${col.name}" without dropping any business records.`,
      confidence: col.missingPct < 10 ? "High" : "Medium",
      recommendedMethod: recommended,
      selectedMethod: recommended,
      availableMethods: isMetric
        ? [
            { value: "impute_median", label: "Median imputation", description: `Fill nulls with ${Number((col.median ?? 0).toFixed(2))}` },
            { value: "impute_mean", label: "Mean imputation", description: `Fill nulls with ${Number((col.mean ?? 0).toFixed(2))}` },
            { value: "forward_fill", label: "Forward fill", description: "Carry previous row value forward" },
            { value: "backward_fill", label: "Backward fill", description: "Use next row value backward" },
            { value: "drop_rows", label: "Drop missing rows", description: "Destructive: removes incomplete records" },
            { value: "drop_column", label: "Drop entire column", description: "Destructive: removes column permanently" },
          ]
        : [
            { value: "impute_mode", label: "Mode imputation", description: `Fill nulls with "${col.mode || "Unknown"}"` },
            { value: "forward_fill", label: "Forward fill", description: "Carry previous value forward" },
            { value: "backward_fill", label: "Backward fill", description: "Use next value backward" },
            { value: "drop_rows", label: "Drop missing rows", description: "Destructive: removes incomplete records" },
            { value: "drop_column", label: "Drop entire column", description: "Destructive: removes column permanently" },
          ],
      destructive: false,
      safeForBatch: col.missingPct <= 10,
      status: "pending",
    });
  }

  // 4. Exact duplicates
  if (profile.exactDuplicateCount > 0) {
    const sampleChanges: SampleChange[] = profile.exactDuplicateRowIndices.slice(0, 6).map((idx) => ({
      rowIndex: idx + 1,
      before: JSON.stringify(rows[idx]).slice(0, 72) + "...",
      after: "Remove duplicate row",
    }));
    proposals.push({
      id: nextId(),
      category: "duplicates",
      column: "All columns",
      issueTitle: "Exact duplicate records",
      issueDescription: `${profile.exactDuplicateCount} rows are exact copies of an earlier record.`,
      affectedCount: profile.exactDuplicateCount,
      affectedPct: profile.duplicatePct,
      sampleChanges,
      reason: "Exact duplicates double-count revenue, volume, and customer metrics in aggregations.",
      expectedImpact: `Removes ${profile.exactDuplicateCount} redundant rows so totals reflect unique transactions.`,
      confidence: "High",
      recommendedMethod: "remove_duplicates",
      selectedMethod: "remove_duplicates",
      availableMethods: [
        { value: "remove_duplicates", label: "Remove exact duplicates", description: "Keep first occurrence, delete identical copies" },
      ],
      destructive: true,
      safeForBatch: false,
      status: "pending",
    });
  }

  // 5. Duplicate IDs
  if (profile.duplicateIdCount > 0 && profile.duplicateIdColumn) {
    const idCol = profile.duplicateIdColumn;
    const sampleChanges: SampleChange[] = profile.duplicateIdValues.slice(0, 6).map((idVal) => {
      const idx = rows.findIndex((r) => String(r[idCol]).trim() === idVal);
      return {
        rowIndex: idx + 1,
        before: `${idCol}: ${idVal} (repeated)`,
        after: "Keep first occurrence only",
      };
    });
    proposals.push({
      id: nextId(),
      category: "duplicates",
      column: idCol,
      issueTitle: "Duplicate identifier values",
      issueDescription: `${profile.duplicateIdCount} extra rows share an existing ${idCol} (${profile.duplicateIdValues.slice(0, 4).join(", ")}).`,
      affectedCount: profile.duplicateIdCount,
      affectedPct: (profile.duplicateIdCount / Math.max(1, rows.length)) * 100,
      sampleChanges,
      reason: "Duplicate IDs can indicate partial re-imports or modified transaction retries. Review before removing.",
      expectedImpact: "Ensures one unique row per identifier. Requires manual approval because field values may differ.",
      confidence: "Medium",
      recommendedMethod: "remove_duplicate_ids",
      selectedMethod: "remove_duplicate_ids",
      availableMethods: [
        { value: "remove_duplicate_ids", label: "Deduplicate by ID (keep first)", description: "Remove subsequent rows with matching ID" },
      ],
      destructive: true,
      safeForBatch: false,
      status: "pending",
    });
  }

  // 6. Outlier detection (IQR & Z-score)
  for (const col of profile.columns) {
    if (col.role !== "metric" || !col.iqrOutlierCount || col.iqrOutlierCount === 0) continue;
    const upper = col.iqrUpper ?? 0;
    const lower = col.iqrLower ?? 0;
    const flagged: SampleChange[] = [];
    const flaggedNums: number[] = [];
    rows.forEach((r, idx) => {
      const n = tryParseNumber(r[col.name]);
      if (n !== null && (n < lower || n > upper)) {
        flaggedNums.push(n);
        if (flagged.length < 6) {
          const capped = n > upper ? upper : lower;
          flagged.push({
            rowIndex: idx + 1,
            before: String(n),
            after: String(Number(capped.toFixed(2))),
            note: n > upper ? `Above IQR upper bound (${lower.toFixed(0)}..${upper.toFixed(0)})` : "Below IQR lower bound",
          });
        }
      }
    });

    proposals.push({
      id: nextId(),
      category: "outliers",
      column: col.name,
      issueTitle: "Statistical outliers flagged (IQR / Z-score)",
      issueDescription: `${col.iqrOutlierCount} values fall outside the IQR fence [${lower.toFixed(1)}, ${upper.toFixed(1)}]; ${col.zScoreOutlierCount || 0} also exceed |Z| > 3.`,
      affectedCount: col.iqrOutlierCount,
      affectedPct: (col.iqrOutlierCount / Math.max(1, rows.length)) * 100,
      sampleChanges: flagged,
      reason: "Extreme values may be genuine high-value enterprise orders or entry errors. Do not remove blindly — choose to keep, cap (winsorize), log-transform, or remove.",
      expectedImpact: "Capping limits extreme skew on means and regression models while preserving the record count.",
      confidence: "Medium",
      recommendedMethod: "cap_iqr",
      selectedMethod: "cap_iqr",
      availableMethods: [
        { value: "keep_outliers", label: "Keep values as-is", description: "Preserve genuine extreme business events" },
        { value: "cap_iqr", label: "Cap at IQR bounds (Winsorize)", description: `Clamp values to [${lower.toFixed(1)}, ${upper.toFixed(1)}]` },
        { value: "log_transform", label: "Add log1p transformed column", description: "Non-destructive variance stabilization" },
        { value: "remove_outliers", label: "Remove outlier rows", description: "Destructive: drops flagged records" },
      ],
      destructive: false,
      safeForBatch: false,
      status: "pending",
      customMeta: { outlierValues: flaggedNums.slice(0, 12) },
    });
  }

  // 7. Smart Feature Engineering Suggestions
  const revCol = profile.numericColumns.find((c) => /revenue|sales/i.test(c));
  const expCol = profile.numericColumns.find((c) => /expense|cost|spend/i.test(c));
  if (revCol && expCol && !profile.numericColumns.some((c) => /profit/i.test(c))) {
    const sampleChanges: SampleChange[] = [];
    rows.slice(0, 5).forEach((r, idx) => {
      const rev = tryParseNumber(r[revCol]) ?? 0;
      const exp = tryParseNumber(r[expCol]) ?? 0;
      sampleChanges.push({
        rowIndex: idx + 1,
        before: `${revCol}: ${rev}, ${expCol}: ${exp}`,
        after: `Profit: ${(rev - exp).toFixed(2)}`,
      });
    });
    proposals.push({
      id: nextId(),
      category: "feature_engineering",
      column: "Profit (new column)",
      issueTitle: "Derive Profit from revenue and expenses",
      issueDescription: `Detected both "${revCol}" and "${expCol}". Adding Profit unlocks direct profitability and margin analysis.`,
      affectedCount: rows.length,
      affectedPct: 100,
      sampleChanges,
      reason: "Business executives evaluate net contribution, not just top-line revenue.",
      expectedImpact: `Adds new numeric column "Profit" = ${revCol} - ${expCol}.`,
      confidence: "High",
      recommendedMethod: "create_profit",
      selectedMethod: "create_profit",
      availableMethods: [
        { value: "create_profit", label: "Create Profit column", description: `${revCol} - ${expCol}` },
        { value: "create_margin", label: "Create Profit & Margin %", description: "Adds both Profit and Margin_Pct" },
      ],
      destructive: false,
      safeForBatch: false,
      status: "pending",
      customMeta: { targetColumn: revCol, secondaryColumn: expCol, formula: `${revCol} - ${expCol}` },
    });
  }

  const leadsCol = profile.numericColumns.find((c) => /leads/i.test(c));
  const convCol = profile.numericColumns.find((c) => /conversion/i.test(c));
  if (leadsCol && convCol && !profile.numericColumns.some((c) => /conv_rate|conversion_rate/i.test(c))) {
    const sampleChanges: SampleChange[] = rows.slice(0, 5).map((r, idx) => {
      const l = tryParseNumber(r[leadsCol]) ?? 0;
      const c = tryParseNumber(r[convCol]) ?? 0;
      return {
        rowIndex: idx + 1,
        before: `${convCol}: ${c}, ${leadsCol}: ${l}`,
        after: `Conversion_Rate_Pct: ${l > 0 ? ((c / l) * 100).toFixed(1) : "0.0"}%`,
      };
    });
    proposals.push({
      id: nextId(),
      category: "feature_engineering",
      column: "Conversion_Rate_Pct (new)",
      issueTitle: "Derive funnel Conversion Rate (%)",
      issueDescription: `Detected "${leadsCol}" and "${convCol}". Creating a rate column normalizes campaign efficiency.`,
      affectedCount: rows.length,
      affectedPct: 100,
      sampleChanges,
      reason: "Raw conversion counts favor high-budget campaigns; conversion rate isolates true channel quality.",
      expectedImpact: "Adds Conversion_Rate_Pct = (Conversions / Leads) × 100.",
      confidence: "High",
      recommendedMethod: "create_conversion_rate",
      selectedMethod: "create_conversion_rate",
      availableMethods: [
        { value: "create_conversion_rate", label: "Create Conversion_Rate_Pct", description: `(${convCol} / ${leadsCol}) × 100` },
      ],
      destructive: false,
      safeForBatch: false,
      status: "pending",
      customMeta: { targetColumn: convCol, secondaryColumn: leadsCol },
    });
  }

  const dateCol = profile.dateColumns[0];
  if (dateCol && !profile.columns.some((c) => /^month$/i.test(c.name))) {
    const sampleChanges: SampleChange[] = rows.slice(0, 5).map((r, idx) => {
      const d = tryParseDate(r[dateCol]);
      const m = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : "N/A";
      const q = d ? `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}` : "N/A";
      return {
        rowIndex: idx + 1,
        before: String(r[dateCol] ?? ""),
        after: `Month: ${m}, Quarter: ${q}`,
      };
    });
    proposals.push({
      id: nextId(),
      category: "feature_engineering",
      column: `${dateCol} → Year/Quarter/Month`,
      issueTitle: "Extract calendar features from date",
      issueDescription: `Deriving Year, Quarter, and Month columns simplifies seasonal and YoY comparisons.`,
      affectedCount: rows.length,
      affectedPct: 100,
      sampleChanges,
      reason: "Pre-computed calendar dimensions allow instant slicing by period without recalculating dates.",
      expectedImpact: "Adds Year, Quarter, and Month columns derived from the date column.",
      confidence: "High",
      recommendedMethod: "create_date_parts",
      selectedMethod: "create_date_parts",
      availableMethods: [
        { value: "create_date_parts", label: "Extract Year, Quarter, Month", description: "Adds three calendar columns" },
      ],
      destructive: false,
      safeForBatch: false,
      status: "pending",
      customMeta: { targetColumn: dateCol },
    });
  }

  // 8. Standardization suggestion on largest-scale numeric column
  const topScaleCol = profile.columns
    .filter((c) => c.role === "metric" && (c.max ?? 0) - (c.min ?? 0) > 1000)
    .sort((a, b) => (b.max ?? 0) - (a.max ?? 0))[0];
  if (topScaleCol) {
    const sampleChanges: SampleChange[] = rows.slice(0, 4).map((r, idx) => {
      const n = tryParseNumber(r[topScaleCol.name]) ?? 0;
      const min = topScaleCol.min ?? 0;
      const max = topScaleCol.max ?? 1;
      return {
        rowIndex: idx + 1,
        before: `${n}`,
        after: `${topScaleCol.name}_scaled: ${((n - min) / Math.max(1, max - min)).toFixed(3)}`,
      };
    });
    proposals.push({
      id: nextId(),
      category: "standardization",
      column: topScaleCol.name,
      issueTitle: "Optional feature scaling for modeling",
      issueDescription: `Range spans ${(topScaleCol.min ?? 0).toFixed(0)} to ${(topScaleCol.max ?? 0).toFixed(0)}. Adding a scaled copy prepares data for ML or composite scoring.`,
      affectedCount: rows.length,
      affectedPct: 100,
      sampleChanges,
      reason: "Min-Max maps values to [0, 1]; Z-score centers at mean 0; Robust scaling resists outliers using IQR.",
      expectedImpact: "Creates a new normalized column while preserving original raw units for business reporting.",
      confidence: "Low",
      recommendedMethod: "scale_minmax",
      selectedMethod: "scale_minmax",
      availableMethods: [
        { value: "scale_minmax", label: "Min-Max scaling [0, 1]", description: "Good for bounded comparisons" },
        { value: "scale_zscore", label: "Standard (Z-score) scaling", description: "Good for roughly normal distributions" },
        { value: "scale_robust", label: "Robust (IQR) scaling", description: "Best when outliers are present" },
      ],
      destructive: false,
      safeForBatch: false,
      status: "pending",
    });
  }

  return proposals;
}

// ─────────────────────── Safe Reversible Execution ───────────────────────

export function applyCleaningOperation(
  inputRows: DataRow[],
  proposal: CleaningProposal
): { rows: DataRow[]; affectedRows: number; summary: string } {
  // Deep clone rows so previous snapshot stays untouched
  let rows: DataRow[] = inputRows.map((r) => ({ ...r }));
  const col = proposal.column;
  const method = proposal.selectedMethod;
  let affected = 0;

  if (method === "parse_currency") {
    rows.forEach((r) => {
      const parsed = tryParseCurrency(r[col]);
      if (parsed !== null && typeof r[col] === "string") {
        r[col] = parsed;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Converted ${affected} currency strings in "${col}" to numeric values.` };
  }

  if (method === "parse_percentage") {
    rows.forEach((r) => {
      const parsed = tryParsePercentage(r[col]);
      if (parsed !== null && typeof r[col] === "string") {
        r[col] = parsed;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Converted ${affected} percentage strings in "${col}" to numeric values.` };
  }

  if (method === "parse_date_iso") {
    rows.forEach((r) => {
      const iso = toIsoDate(r[col]);
      if (iso && String(r[col]).trim() !== iso) {
        r[col] = iso;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Standardized ${affected} dates in "${col}" to YYYY-MM-DD.` };
  }

  if (method === "parse_boolean") {
    rows.forEach((r) => {
      const b = tryParseBoolean(r[col]);
      if (b !== null && r[col] !== b) {
        r[col] = b;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Normalized ${affected} boolean values in "${col}" to true/false.` };
  }

  if (method === "trim_and_title_case") {
    rows.forEach((r) => {
      const v = r[col];
      if (!isMissing(v)) {
        const clean = toTitleCase(String(v));
        if (clean !== String(v)) {
          r[col] = clean;
          affected++;
        }
      }
    });
    return { rows, affectedRows: affected, summary: `Trimmed and normalized capitalization on ${affected} rows in "${col}".` };
  }

  if (method === "merge_spelling_variants") {
    const map = proposal.customMeta?.spellingMap || {};
    rows.forEach((r) => {
      const v = r[col];
      if (!isMissing(v)) {
        const key = String(v).trim().toLowerCase();
        if (map[key]) {
          r[col] = map[key];
          affected++;
        }
      }
    });
    return { rows, affectedRows: affected, summary: `Consolidated ${affected} spelling variations in "${col}".` };
  }

  if (method === "impute_mean" || method === "impute_median") {
    const nums = rows.map((r) => tryParseNumber(r[col])).filter((x): x is number => x !== null);
    const sorted = [...nums].sort((a, b) => a - b);
    const fill = method === "impute_mean" ? computeMean(nums) : quantile(sorted, 0.5);
    const rounded = Number(fill.toFixed(2));
    rows.forEach((r) => {
      if (isMissing(r[col])) {
        r[col] = rounded;
        affected++;
      }
    });
    return {
      rows,
      affectedRows: affected,
      summary: `Imputed ${affected} missing cells in "${col}" using ${method === "impute_mean" ? "mean" : "median"} (${rounded}).`,
    };
  }

  if (method === "impute_mode") {
    const counts = new Map<string, number>();
    rows.forEach((r) => {
      const v = r[col];
      if (!isMissing(v)) {
        const k = String(v);
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    });
    const mode = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Unknown";
    rows.forEach((r) => {
      if (isMissing(r[col])) {
        r[col] = mode;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Imputed ${affected} missing values in "${col}" with mode "${mode}".` };
  }

  if (method === "forward_fill") {
    let last: CellValue = null;
    rows.forEach((r) => {
      if (!isMissing(r[col])) {
        last = r[col];
      } else if (last !== null) {
        r[col] = last;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Forward-filled ${affected} missing cells in "${col}".` };
  }

  if (method === "backward_fill") {
    let next: CellValue = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (!isMissing(rows[i][col])) {
        next = rows[i][col];
      } else if (next !== null) {
        rows[i][col] = next;
        affected++;
      }
    }
    return { rows, affectedRows: affected, summary: `Backward-filled ${affected} missing cells in "${col}".` };
  }

  if (method === "drop_rows") {
    const before = rows.length;
    rows = rows.filter((r) => !isMissing(r[col]));
    affected = before - rows.length;
    return { rows, affectedRows: affected, summary: `Dropped ${affected} rows with missing values in "${col}".` };
  }

  if (method === "drop_column") {
    rows.forEach((r) => {
      delete r[col];
    });
    return { rows, affectedRows: rows.length, summary: `Removed column "${col}" with explicit user approval.` };
  }

  if (method === "remove_duplicates") {
    const cols = rows.length > 0 ? Object.keys(rows[0]) : [];
    const seen = new Set<string>();
    const kept: DataRow[] = [];
    rows.forEach((r) => {
      const sig = JSON.stringify(cols.map((c) => r[c] ?? null));
      if (seen.has(sig)) affected++;
      else {
        seen.add(sig);
        kept.push(r);
      }
    });
    return { rows: kept, affectedRows: affected, summary: `Removed ${affected} exact duplicate rows.` };
  }

  if (method === "remove_duplicate_ids") {
    const seen = new Set<string>();
    const kept: DataRow[] = [];
    rows.forEach((r) => {
      const v = r[col];
      if (isMissing(v)) {
        kept.push(r);
        return;
      }
      const key = String(v).trim();
      if (seen.has(key)) affected++;
      else {
        seen.add(key);
        kept.push(r);
      }
    });
    return { rows: kept, affectedRows: affected, summary: `Removed ${affected} duplicate rows by "${col}" (kept first occurrence).` };
  }

  if (method === "keep_outliers") {
    return { rows, affectedRows: 0, summary: `Reviewed and explicitly retained outliers in "${col}" as valid business events.` };
  }

  if (method === "cap_iqr" || method === "remove_outliers") {
    const nums = rows.map((r) => tryParseNumber(r[col])).filter((x): x is number => x !== null);
    const sorted = [...nums].sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lo = q1 - 1.5 * iqr;
    const hi = q3 + 1.5 * iqr;

    if (method === "cap_iqr") {
      rows.forEach((r) => {
        const n = tryParseNumber(r[col]);
        if (n !== null && n > hi) {
          r[col] = Number(hi.toFixed(2));
          affected++;
        } else if (n !== null && n < lo) {
          r[col] = Number(lo.toFixed(2));
          affected++;
        }
      });
      return { rows, affectedRows: affected, summary: `Capped ${affected} outliers in "${col}" to IQR fence [${lo.toFixed(1)}, ${hi.toFixed(1)}].` };
    } else {
      const before = rows.length;
      rows = rows.filter((r) => {
        const n = tryParseNumber(r[col]);
        return n === null || (n >= lo && n <= hi);
      });
      affected = before - rows.length;
      return { rows, affectedRows: affected, summary: `Removed ${affected} outlier rows outside IQR bounds in "${col}".` };
    }
  }

  if (method === "log_transform") {
    const newCol = `${col}_log1p`;
    rows.forEach((r) => {
      const n = tryParseNumber(r[col]);
      r[newCol] = n !== null && n >= 0 ? Number(Math.log1p(n).toFixed(4)) : null;
      affected++;
    });
    return { rows, affectedRows: affected, summary: `Added log1p transformed feature "${newCol}".` };
  }

  if (method === "scale_minmax" || method === "scale_zscore" || method === "scale_robust") {
    const nums = rows.map((r) => tryParseNumber(r[col])).filter((x): x is number => x !== null);
    const sorted = [...nums].sort((a, b) => a - b);
    const min = sorted[0] ?? 0;
    const max = sorted[sorted.length - 1] ?? 1;
    const mean = computeMean(nums);
    const std = computeStdDev(nums, mean) || 1;
    const med = quantile(sorted, 0.5);
    const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25) || 1;
    const suffix = method === "scale_minmax" ? "minmax" : method === "scale_zscore" ? "zscore" : "robust";
    const newCol = `${col}_${suffix}`;
    rows.forEach((r) => {
      const n = tryParseNumber(r[col]);
      if (n === null) {
        r[newCol] = null;
      } else if (method === "scale_minmax") {
        r[newCol] = Number(((n - min) / Math.max(1e-9, max - min)).toFixed(4));
      } else if (method === "scale_zscore") {
        r[newCol] = Number(((n - mean) / std).toFixed(4));
      } else {
        r[newCol] = Number(((n - med) / iqr).toFixed(4));
      }
      affected++;
    });
    return { rows, affectedRows: affected, summary: `Created standardized column "${newCol}" using ${suffix} scaling.` };
  }

  if (method === "create_profit" || method === "create_margin") {
    const revCol = proposal.customMeta?.targetColumn || "Revenue";
    const expCol = proposal.customMeta?.secondaryColumn || "Expenses";
    rows.forEach((r) => {
      const rev = tryParseNumber(r[revCol]);
      const exp = tryParseNumber(r[expCol]);
      if (rev !== null && exp !== null) {
        const profit = Number((rev - exp).toFixed(2));
        r["Profit"] = profit;
        if (method === "create_margin") {
          r["Margin_Pct"] = rev !== 0 ? Number(((profit / rev) * 100).toFixed(1)) : 0;
        }
        affected++;
      } else {
        r["Profit"] = null;
        if (method === "create_margin") r["Margin_Pct"] = null;
      }
    });
    return {
      rows,
      affectedRows: affected,
      summary:
        method === "create_margin"
          ? `Added derived columns "Profit" and "Margin_Pct" across ${affected} rows.`
          : `Added derived column "Profit" = ${revCol} - ${expCol} across ${affected} rows.`,
    };
  }

  if (method === "create_conversion_rate") {
    const numCol = proposal.customMeta?.targetColumn || "Conversions";
    const denCol = proposal.customMeta?.secondaryColumn || "Leads";
    rows.forEach((r) => {
      const c = tryParseNumber(r[numCol]);
      const l = tryParseNumber(r[denCol]);
      r["Conversion_Rate_Pct"] = c !== null && l !== null && l > 0 ? Number(((c / l) * 100).toFixed(2)) : null;
      affected++;
    });
    return { rows, affectedRows: affected, summary: `Added derived column "Conversion_Rate_Pct" across ${affected} rows.` };
  }

  if (method === "create_date_parts") {
    const dCol = proposal.customMeta?.targetColumn || col;
    rows.forEach((r) => {
      const d = tryParseDate(r[dCol]);
      if (d) {
        r["Year"] = d.getFullYear();
        r["Quarter"] = `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
        r["Month"] = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        affected++;
      }
    });
    return { rows, affectedRows: affected, summary: `Extracted Year, Quarter, and Month columns from "${dCol}".` };
  }

  return { rows, affectedRows: 0, summary: "No changes applied." };
}
