export type MarketingSourceType = "google_ads" | "meta_ads" | "ga4" | "orders";

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export interface MdiaSettings {
  brandName: string;
  currency: CurrencyCode;
  targetRoas: number;
  targetMer: number;
  targetCpa: number;
  minWasteThreshold: number;
  reportDay: "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Sunday";
}

export const DEFAULT_MDIA_SETTINGS: MdiaSettings = {
  brandName: "My Store",
  currency: "INR",
  targetRoas: 3.0,
  targetMer: 4.0,
  targetCpa: 500,
  minWasteThreshold: 15000,
  reportDay: "Monday",
};

export interface SourceDetectionResult {
  sourceType: MarketingSourceType;
  confidence: "High" | "Medium" | "Low";
  score: number;
  matchedColumns: string[];
  reason: string;
}

export interface NormalizedAdRow {
  date: string; // YYYY-MM-DD
  platform: "Google Ads" | "Meta Ads";
  campaign: string;
  audience: string;
  spend: number;
  revenue: number;
  conversions: number;
  clicks: number;
  impressions: number;
}

export interface NormalizedGa4Row {
  date: string; // YYYY-MM-DD
  channel: string;
  landingPage: string;
  sessions: number;
  users: number;
  conversions: number;
  bounceRate: number; // 0..100
  revenue: number;
}

export interface NormalizedOrderRow {
  date: string; // YYYY-MM-DD
  orderId: string;
  revenue: number;
  channel: string;
  customerType: "new" | "returning" | "unknown";
}

export interface UploadedSourceMeta {
  datasetId: string;
  sourceType: MarketingSourceType;
  detectionConfidence: "High" | "Medium" | "Low";
  matchedColumns: string[];
  detectionReason: string;
  uploadedAt: string;
  fileName: string;
  rowCount: number;
}

export interface MetricWithDelta {
  current: number;
  previous: number;
  deltaPct: number | null; // null if previous is 0
  deltaAbs: number;
}

export interface CampaignRollup {
  key: string;
  platform: "Google Ads" | "Meta Ads";
  campaign: string;
  audience: string;
  spend: number;
  prevSpend: number;
  revenue: number;
  prevRevenue: number;
  conversions: number;
  clicks: number;
  impressions: number;
  roas: number;
  cpa: number;
  ctr: number;
  cvr: number;
  status: "scale" | "healthy" | "optimize" | "waste";
}

export interface DailyMarketingPoint {
  date: string;
  label: string;
  revenue: number;
  adRevenue: number;
  spend: number;
  googleSpend: number;
  metaSpend: number;
  conversions: number;
  roas: number;
  mer: number;
}

export interface MarketingSummary {
  hasData: boolean;
  hasPreviousWeek: boolean;
  revenueSource: "store_orders" | "ad_platforms" | "ga4" | "none";
  currentStart: string;
  currentEnd: string;
  previousStart: string;
  previousEnd: string;
  totalDays: number;
  kpis: {
    revenue: MetricWithDelta;
    spend: MetricWithDelta;
    adRevenue: MetricWithDelta;
    roas: MetricWithDelta;
    mer: MetricWithDelta;
    cpa: MetricWithDelta;
    conversions: MetricWithDelta;
    aov: MetricWithDelta;
  };
  daily: DailyMarketingPoint[];
  channels: Array<{
    platform: "Google Ads" | "Meta Ads";
    spend: number;
    revenue: number;
    conversions: number;
    clicks: number;
    impressions: number;
    roas: number;
    cpa: number;
    shareOfSpend: number;
  }>;
  campaigns: CampaignRollup[];
  audiences: Array<{
    platform: "Google Ads" | "Meta Ads";
    audience: string;
    spend: number;
    revenue: number;
    conversions: number;
    clicks: number;
    roas: number;
    cpa: number;
    cvr: number;
  }>;
  funnelPages: Array<{
    channel: string;
    landingPage: string;
    sessions: number;
    conversions: number;
    cvr: number;
    bounceRate: number;
    revenue: number;
  }>;
}

export type OpportunityKind = "waste" | "scale" | "audience" | "optimization";

export interface MarketingOpportunity {
  id: string;
  kind: OpportunityKind;
  title: string;
  platform: string;
  campaign: string;
  audience: string;
  finding: string;
  evidence: string;
  estimatedImpact: number;
  impactType: "savings" | "revenue";
  confidence: "High" | "Medium" | "Low";
  recommendedAction: string;
  status: "open" | "testing" | "decided" | "dismissed";
}

export interface MarketingExperiment {
  id: string;
  opportunityId?: string;
  title: string;
  hypothesis: string;
  platform: string;
  campaign: string;
  status: "draft" | "running" | "completed" | "paused";
  variantAName: string;
  variantBName: string;
  variantASessions: number;
  variantAConversions: number;
  variantARevenue: number;
  variantBSessions: number;
  variantBConversions: number;
  variantBRevenue: number;
  startDate: string;
  endDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExperimentEvaluation {
  cvrA: number;
  cvrB: number;
  cvrLiftPct: number | null;
  rpsA: number;
  rpsB: number;
  revenueDelta: number;
  pValue: number | null;
  confidencePct: number | null;
  verdict: "winner_b" | "winner_a" | "inconclusive" | "insufficient_data";
  summary: string;
}

export type MarketingDecisionCategory =
  | "budget_increase"
  | "pause_campaign"
  | "audience_change"
  | "creative_refresh"
  | "bid_optimization"
  | "other";

export interface MarketingDecision {
  id: string;
  opportunityId?: string;
  experimentId?: string;
  category: MarketingDecisionCategory;
  title: string;
  rationale: string;
  owner: string;
  platform: string;
  campaign: string;
  expectedImpact: string;
  actualOutcome: string;
  status: "proposed" | "in_progress" | "completed" | "reverted";
  impactRating: "Positive" | "Neutral" | "Negative" | "Pending";
  decidedAt: string;
  updatedAt: string;
}

export const SOURCE_META: Record<
  MarketingSourceType,
  { label: string; shortLabel: string; description: string; sampleColumns: string[] }
> = {
  google_ads: {
    label: "Google Ads",
    shortLabel: "Google Ads",
    description: "Search, Shopping & Performance Max campaign spend, clicks, conversions, and revenue.",
    sampleColumns: ["Date", "Campaign", "Ad Group", "Cost", "Clicks", "Impressions", "Conversions", "Conv. value"],
  },
  meta_ads: {
    label: "Meta Ads",
    shortLabel: "Meta Ads",
    description: "Facebook & Instagram ad sets, audiences, amount spent, reach, purchases, and value.",
    sampleColumns: ["Date", "Campaign name", "Ad set name", "Amount spent", "Impressions", "Link clicks", "Purchases", "Purchase conversion value"],
  },
  ga4: {
    label: "Web Analytics (GA4)",
    shortLabel: "GA4",
    description: "Sessions, landing pages, bounce rate, conversion events, and traffic channels.",
    sampleColumns: ["Date", "Session default channel group", "Landing page", "Sessions", "Total users", "Conversions", "Bounce rate", "Total revenue"],
  },
  orders: {
    label: "Store Orders",
    shortLabel: "Orders",
    description: "Ground-truth Shopify/WooCommerce orders used to calculate true MER and AOV.",
    sampleColumns: ["Order Date", "Order ID", "Total Price", "Sales Channel", "Customer Type"],
  },
};
