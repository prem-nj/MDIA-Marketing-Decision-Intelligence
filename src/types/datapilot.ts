export type CellValue = string | number | boolean | null | undefined;
export type DataRow = Record<string, CellValue>;

export type ColumnType =
  | "number"
  | "currency"
  | "percentage"
  | "date"
  | "boolean"
  | "categorical"
  | "text"
  | "id";

export type NavSection =
  | "overview"
  | "datasets"
  | "profiling"
  | "preprocessing"
  | "analyst"
  | "visualizations"
  | "insights"
  | "decisions"
  | "reports"
  | "settings";

export interface HistogramBin {
  label: string;
  count: number;
  start: number;
  end: number;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percent: number;
}

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  role: "metric" | "dimension" | "date" | "identifier" | "boolean";
  totalCount: number;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValues: string[];
  // Numeric stats
  min?: number;
  q1?: number;
  median?: number;
  mean?: number;
  q3?: number;
  max?: number;
  stdDev?: number;
  skewness?: number;
  iqrOutlierCount?: number;
  zScoreOutlierCount?: number;
  iqrLower?: number;
  iqrUpper?: number;
  histogram?: HistogramBin[];
  // Categorical / text stats
  topValues?: CategoryFrequency[];
  mode?: string;
  whitespaceIssueCount?: number;
  casingIssueCount?: number;
  spellingVariants?: Array<{ canonical: string; variants: string[]; count: number }>;
  // Format inconsistencies
  invalidFormatCount?: number;
  currencyCount?: number;
  percentCount?: number;
  dateFormatVariants?: string[];
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  pValue: number;
  sampleSize: number;
  significant: boolean; // true only if pValue < 0.05 && sampleSize >= 10
  strength: "Strong" | "Moderate" | "Weak" | "Negligible";
}

export interface QualityBreakdown {
  overallScore: number;
  completenessScore: number;
  completenessWeight: number;
  uniquenessScore: number;
  uniquenessWeight: number;
  consistencyScore: number;
  consistencyWeight: number;
  outlierScore: number;
  outlierWeight: number;
  methodology: string;
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  missingCellCount: number;
  missingPct: number;
  exactDuplicateCount: number;
  exactDuplicateRowIndices: number[];
  duplicatePct: number;
  duplicateIdColumn?: string;
  duplicateIdCount: number;
  duplicateIdValues: string[];
  potentialDuplicateTxCount: number;
  outlierCellCount: number;
  numericColumns: string[];
  categoricalColumns: string[];
  dateColumns: string[];
  booleanColumns: string[];
  idColumns: string[];
  potentialTargetColumn?: string;
  columns: ColumnProfile[];
  correlations: CorrelationPair[];
  quality: QualityBreakdown;
}

export type OperationCategory =
  | "missing_values"
  | "duplicates"
  | "outliers"
  | "type_correction"
  | "inconsistency"
  | "standardization"
  | "feature_engineering";

export type CleaningMethod =
  | "impute_mean"
  | "impute_median"
  | "impute_mode"
  | "forward_fill"
  | "backward_fill"
  | "drop_rows"
  | "drop_column"
  | "remove_duplicates"
  | "remove_duplicate_ids"
  | "keep_outliers"
  | "remove_outliers"
  | "cap_iqr"
  | "log_transform"
  | "parse_currency"
  | "parse_percentage"
  | "parse_date_iso"
  | "parse_boolean"
  | "trim_and_title_case"
  | "merge_spelling_variants"
  | "scale_minmax"
  | "scale_zscore"
  | "scale_robust"
  | "encode_numeric"
  | "create_profit"
  | "create_margin"
  | "create_date_parts"
  | "create_conversion_rate"
  | "create_age_from_dob";

export interface SampleChange {
  rowIndex: number;
  before: string;
  after: string;
  note?: string;
}

export interface CleaningProposal {
  id: string;
  category: OperationCategory;
  column: string;
  issueTitle: string;
  issueDescription: string;
  affectedCount: number;
  affectedPct: number;
  sampleChanges: SampleChange[];
  reason: string;
  expectedImpact: string;
  confidence: "High" | "Medium" | "Low";
  recommendedMethod: CleaningMethod;
  selectedMethod: CleaningMethod;
  availableMethods: Array<{ value: CleaningMethod; label: string; description: string }>;
  destructive: boolean;
  safeForBatch: boolean;
  status: "pending" | "approved" | "rejected";
  appliedAt?: string;
  versionApplied?: number;
  customMeta?: {
    targetColumn?: string;
    formula?: string;
    secondaryColumn?: string;
    spellingMap?: Record<string, string>;
    outlierValues?: number[];
  };
}

export interface AuditLogEntry {
  id: string;
  datasetId: string;
  datasetVersion: number;
  operationId: string;
  category: OperationCategory;
  column: string;
  operationLabel: string;
  affectedRows: number;
  approvalType: "manual_approve" | "batch_approve" | "modified_approve" | "rejected" | "restored";
  timestamp: string;
  summary: string;
  recoverableVersion: number;
}

export interface DatasetVersion {
  version: number;
  label: string;
  timestamp: string;
  rowCount: number;
  columnCount: number;
  qualityScore: number;
  note: string;
  rows: DataRow[];
}

export interface DatasetRecord {
  id: string;
  name: string;
  fileName: string;
  sourceType: "csv" | "xlsx" | "json" | "sample";
  uploadedAt: string;
  isSample?: boolean;
  rawRows: DataRow[];
  rawProfile: DatasetProfile;
  currentVersion: number;
  versions: DatasetVersion[];
  proposals: CleaningProposal[];
  auditLog: AuditLogEntry[];
}

export type ChartType =
  | "bar"
  | "line"
  | "area"
  | "pie"
  | "donut"
  | "scatter"
  | "histogram"
  | "kpi"
  | "table";

export interface QueryFilter {
  column: string;
  operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains";
  value: string;
}

export interface QueryPlan {
  intent:
    | "aggregate"
    | "trend"
    | "comparison"
    | "ranking"
    | "distribution"
    | "correlation"
    | "anomaly"
    | "kpi";
  title: string;
  reasoning: string;
  groupBy?: string;
  dateGrain?: "none" | "day" | "month" | "quarter" | "year";
  metric?: string;
  secondaryMetric?: string;
  aggregation: "sum" | "avg" | "median" | "min" | "max" | "count" | "count_distinct" | "ratio";
  numerator?: string;
  denominator?: string;
  filters?: QueryFilter[];
  sortBy?: "value" | "label";
  sortOrder?: "asc" | "desc";
  limit?: number;
  chartType: ChartType;
  followUpSuggestions: string[];
}

export interface QueryResult {
  plan: QueryPlan;
  rows: Array<Record<string, string | number | null>>;
  xKey: string;
  yKey: string;
  secondaryYKey?: string;
  yLabel: string;
  xLabel: string;
  unit?: string;
  headlineValue?: number;
  headlineFormatted?: string;
  executionSummary: string;
  columnsUsed: string[];
  stats?: Record<string, string | number | null>;
}

export interface AnalystMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  keyFinding?: string;
  methodology?: string;
  caveat?: string;
  result?: QueryResult;
  followUps?: string[];
  error?: string;
  source?: "gemini" | "local";
}

export interface SavedChart {
  id: string;
  datasetId: string;
  title: string;
  chartType: ChartType;
  xKey: string;
  yKey: string;
  secondaryYKey?: string;
  xLabel: string;
  yLabel: string;
  unit?: string;
  rows: Array<Record<string, string | number | null>>;
  explanation: string;
  pinnedToDashboard: boolean;
  includeInDeck: boolean;
  createdAt: string;
}

export interface InsightItem {
  id: string;
  datasetId: string;
  title: string;
  category: "trend" | "anomaly" | "correlation" | "opportunity" | "risk" | "segment";
  finding: string;
  supportingEvidence: string;
  businessImpact: string;
  confidence: "High" | "Medium" | "Low";
  recommendedAction: string;
  limitation: string;
  status: "new" | "accepted" | "rejected" | "modified";
  includeInDeck: boolean;
  createdAt: string;
  pValue?: number;
  source: "statistical" | "ai";
}

export interface DecisionRecord {
  id: string;
  datasetId: string;
  insightId?: string;
  title: string;
  description: string;
  owner: string;
  targetMetric: string;
  baselineValue: string;
  targetValue: string;
  actualOutcome: string;
  status: "proposed" | "in_progress" | "completed" | "archived";
  impactRating: "Positive" | "Neutral" | "Negative" | "Pending";
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomGoal {
  id: string;
  datasetId: string;
  label: string;
  column: string;
  aggregation: "sum" | "avg" | "count" | "max";
  targetValue: number;
  unit: string;
}

export interface ExportHistoryItem {
  id: string;
  datasetId: string;
  datasetName: string;
  title: string;
  format: "pptx" | "pdf" | "csv" | "json";
  audience: string;
  slideCount?: number;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  datasetId: string;
  title: string;
  cadence: "daily" | "weekly" | "monthly" | "custom";
  summary: string;
  kpiSnapshot: Array<{ label: string; value: string }>;
  createdAt: string;
}
