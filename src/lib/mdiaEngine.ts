import { DataRow } from "../types/datapilot";
import {
  CampaignRollup,
  CurrencyCode,
  DailyMarketingPoint,
  ExperimentEvaluation,
  MarketingDecision,
  MarketingExperiment,
  MarketingOpportunity,
  MarketingSourceType,
  MarketingSummary,
  MdiaSettings,
  MetricWithDelta,
  NormalizedAdRow,
  NormalizedGa4Row,
  NormalizedOrderRow,
  SourceDetectionResult,
} from "../types/mdia";
import { toIsoDate, tryParseNumber } from "./dataEngine";

// ─────────────────────── Formatting Helpers ───────────────────────

const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export function getCurrencySymbol(currency: CurrencyCode): string {
  return CURRENCY_SYMBOL[currency] || "₹";
}

export function formatMoney(
  value: number,
  currency: CurrencyCode = "INR",
  compact = true
): string {
  if (!Number.isFinite(value)) return `${getCurrencySymbol(currency)}0`;
  const sym = getCurrencySymbol(currency);
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (currency === "INR") {
    if (compact) {
      if (abs >= 1e7) return `${sign}${sym}${(abs / 1e7).toFixed(2).replace(/\.00$/, "")}Cr`;
      if (abs >= 1e5) return `${sign}${sym}${(abs / 1e5).toFixed(1).replace(/\.0$/, "")}L`;
      if (abs >= 1e4) return `${sign}${sym}${(abs / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    }
    return `${sign}${sym}${Math.round(abs).toLocaleString("en-IN")}`;
  }

  if (compact) {
    if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(2).replace(/\.00$/, "")}M`;
    if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return `${sign}${sym}${Math.round(abs).toLocaleString("en-US")}`;
}

export function formatRatio(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0.0x";
  return `${value.toFixed(1)}x`;
}

export function formatPct(value: number | null, withSign = true): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = withSign && value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

// ─────────────────────── Column-Based Auto Detection ───────────────────────

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const SOURCE_SIGNATURES: Record<
  MarketingSourceType,
  Array<{ term: string; weight: number; label?: string }>
> = {
  google_ads: [
    { term: "conv value", weight: 4 },
    { term: "conversion value", weight: 3 },
    { term: "cost", weight: 3 },
    { term: "impr", weight: 3 },
    { term: "avg cpc", weight: 4 },
    { term: "ad group", weight: 4 },
    { term: "search impr", weight: 4 },
    { term: "search", weight: 1 },
    { term: "google", weight: 5 },
    { term: "campaign", weight: 2 },
    { term: "clicks", weight: 2 },
    { term: "conversions", weight: 2 },
    { term: "interaction", weight: 2 },
    { term: "quality score", weight: 4 },
  ],
  meta_ads: [
    { term: "amount spent", weight: 5 },
    { term: "ad set", weight: 5 },
    { term: "adset", weight: 5 },
    { term: "purchase conversion value", weight: 5 },
    { term: "purchases", weight: 3 },
    { term: "reach", weight: 3 },
    { term: "frequency", weight: 4 },
    { term: "cpm", weight: 3 },
    { term: "link clicks", weight: 4 },
    { term: "results", weight: 2 },
    { term: "meta", weight: 5 },
    { term: "facebook", weight: 5 },
    { term: "instagram", weight: 4 },
    { term: "audience", weight: 2 },
    { term: "campaign", weight: 2 },
  ],
  ga4: [
    { term: "sessions", weight: 5 },
    { term: "session default channel", weight: 6 },
    { term: "engagement rate", weight: 5 },
    { term: "bounce rate", weight: 5 },
    { term: "landing page", weight: 5 },
    { term: "total users", weight: 4 },
    { term: "active users", weight: 4 },
    { term: "users", weight: 3 },
    { term: "pageviews", weight: 4 },
    { term: "views", weight: 2 },
    { term: "ga4", weight: 6 },
    { term: "source medium", weight: 4 },
    { term: "channel group", weight: 4 },
    { term: "add to cart", weight: 3 },
    { term: "event count", weight: 4 },
  ],
  orders: [
    { term: "order id", weight: 6 },
    { term: "order number", weight: 6 },
    { term: "order date", weight: 5 },
    { term: "total price", weight: 5 },
    { term: "subtotal", weight: 4 },
    { term: "net sales", weight: 5 },
    { term: "gross sales", weight: 5 },
    { term: "customer type", weight: 4 },
    { term: "customer email", weight: 4 },
    { term: "financial status", weight: 5 },
    { term: "fulfillment", weight: 4 },
    { term: "sku", weight: 4 },
    { term: "sales channel", weight: 4 },
    { term: "shopify", weight: 6 },
    { term: "order value", weight: 5 },
    { term: "lineitem", weight: 4 },
  ],
};

export function detectMarketingSource(
  headers: string[],
  fileName = ""
): SourceDetectionResult {
  const normCols = headers.map((h) => ({ raw: h, norm: normHeader(h) }));
  const normFile = normHeader(fileName);

  const scores: Record<MarketingSourceType, { score: number; matched: string[] }> = {
    google_ads: { score: 0, matched: [] },
    meta_ads: { score: 0, matched: [] },
    ga4: { score: 0, matched: [] },
    orders: { score: 0, matched: [] },
  };

  (Object.keys(SOURCE_SIGNATURES) as MarketingSourceType[]).forEach((src) => {
    const sigs = SOURCE_SIGNATURES[src];
    const matchedSet = new Set<string>();
    let total = 0;

    for (const sig of sigs) {
      let hit = false;
      for (const col of normCols) {
        if (col.norm.includes(sig.term)) {
          total += sig.weight;
          matchedSet.add(col.raw);
          hit = true;
          break;
        }
      }
      if (!hit && normFile.includes(sig.term) && sig.weight >= 4) {
        total += 2;
      }
    }

    scores[src] = { score: total, matched: Array.from(matchedSet) };
  });

  const ranked = (Object.entries(scores) as Array<[MarketingSourceType, { score: number; matched: string[] }]>).sort(
    (a, b) => b[1].score - a[1].score
  );

  const [bestType, bestData] = ranked[0];
  const secondScore = ranked[1]?.[1].score ?? 0;
  const margin = bestData.score - secondScore;

  let confidence: SourceDetectionResult["confidence"] = "Low";
  if (bestData.score >= 10 && margin >= 3) confidence = "High";
  else if (bestData.score >= 5) confidence = "Medium";

  const labelMap: Record<MarketingSourceType, string> = {
    google_ads: "Google Ads",
    meta_ads: "Meta Ads",
    ga4: "Web Analytics (GA4)",
    orders: "Store Orders",
  };

  const reason =
    bestData.matched.length > 0
      ? `Matched ${labelMap[bestType]} columns: ${bestData.matched.slice(0, 4).join(", ")}`
      : `Low column match — defaulted to ${labelMap[bestType]}. You can switch the source manually.`;

  return {
    sourceType: bestType,
    confidence,
    score: bestData.score,
    matchedColumns: bestData.matched,
    reason,
  };
}

// ─────────────────────── Flexible Column Mappers ───────────────────────

function findColumn(headers: string[], candidates: string[]): string | undefined {
  const normed = headers.map((h) => ({ raw: h, norm: normHeader(h) }));
  // Exact match pass
  for (const cand of candidates) {
    const c = normHeader(cand);
    const exact = normed.find((h) => h.norm === c);
    if (exact) return exact.raw;
  }
  // Substring match pass
  for (const cand of candidates) {
    const c = normHeader(cand);
    const hit = normed.find((h) => h.norm.includes(c));
    if (hit) return hit.raw;
  }
  return undefined;
}

function normalizeDateCell(val: unknown): string {
  const iso = toIsoDate(val as string | number | null | undefined);
  if (iso) return iso;
  return new Date().toISOString().slice(0, 10);
}

export function normalizeAdRows(
  rows: DataRow[],
  platform: "Google Ads" | "Meta Ads"
): NormalizedAdRow[] {
  if (rows.length === 0) return [];
  const headers = Object.keys(rows[0]);

  const dateCol = findColumn(headers, ["date", "day", "reporting starts", "week", "period"]);
  const campaignCol = findColumn(headers, ["campaign name", "campaign", "camapign"]);
  const audienceCol = findColumn(headers, [
    "ad set name",
    "ad set",
    "adset",
    "audience",
    "ad group",
    "targeting",
    "segment",
  ]);
  const spendCol = findColumn(headers, [
    "amount spent",
    "cost",
    "spend",
    "ad spend",
    "total spend",
    "spent",
  ]);
  const revCol = findColumn(headers, [
    "purchase conversion value",
    "conv value",
    "conversion value",
    "purchases conversion value",
    "revenue",
    "sales",
    "value",
    "attributed revenue",
  ]);
  const convCol = findColumn(headers, [
    "purchases",
    "conversions",
    "conv",
    "orders",
    "results",
    "purchase",
  ]);
  const clicksCol = findColumn(headers, ["link clicks", "clicks", "all clicks", "click"]);
  const impCol = findColumn(headers, ["impressions", "impr", "impression", "reach"]);

  return rows.map((r) => {
    const spend = spendCol ? Math.max(0, tryParseNumber(r[spendCol]) ?? 0) : 0;
    const revenue = revCol ? Math.max(0, tryParseNumber(r[revCol]) ?? 0) : 0;
    const conversions = convCol ? Math.max(0, tryParseNumber(r[convCol]) ?? 0) : 0;
    const clicks = clicksCol ? Math.max(0, tryParseNumber(r[clicksCol]) ?? 0) : 0;
    const impressions = impCol ? Math.max(0, tryParseNumber(r[impCol]) ?? 0) : 0;

    return {
      date: dateCol ? normalizeDateCell(r[dateCol]) : new Date().toISOString().slice(0, 10),
      platform,
      campaign: campaignCol ? String(r[campaignCol] ?? "Unnamed Campaign").trim() || "Unnamed Campaign" : "Unnamed Campaign",
      audience: audienceCol ? String(r[audienceCol] ?? "All Audiences").trim() || "All Audiences" : "All Audiences",
      spend,
      revenue,
      conversions,
      clicks,
      impressions,
    };
  });
}

export function normalizeGa4Rows(rows: DataRow[]): NormalizedGa4Row[] {
  if (rows.length === 0) return [];
  const headers = Object.keys(rows[0]);

  const dateCol = findColumn(headers, ["date", "day"]);
  const chCol = findColumn(headers, [
    "session default channel group",
    "channel group",
    "default channel",
    "source medium",
    "channel",
    "source",
  ]);
  const pageCol = findColumn(headers, ["landing page", "page path", "page", "url"]);
  const sessCol = findColumn(headers, ["sessions", "session", "visits"]);
  const usersCol = findColumn(headers, ["total users", "active users", "users", "new users"]);
  const convCol = findColumn(headers, ["conversions", "key events", "purchases", "ecommerce purchases", "transactions"]);
  const bounceCol = findColumn(headers, ["bounce rate", "bounce"]);
  const revCol = findColumn(headers, ["total revenue", "purchase revenue", "revenue", "value"]);

  return rows.map((r) => {
    let bounce = bounceCol ? tryParseNumber(r[bounceCol]) ?? 0 : 0;
    if (bounce > 0 && bounce <= 1) bounce = bounce * 100;
    return {
      date: dateCol ? normalizeDateCell(r[dateCol]) : new Date().toISOString().slice(0, 10),
      channel: chCol ? String(r[chCol] ?? "Organic / Direct").trim() || "Organic / Direct" : "Organic / Direct",
      landingPage: pageCol ? String(r[pageCol] ?? "/").trim() || "/" : "/",
      sessions: sessCol ? Math.max(0, tryParseNumber(r[sessCol]) ?? 0) : 0,
      users: usersCol ? Math.max(0, tryParseNumber(r[usersCol]) ?? 0) : 0,
      conversions: convCol ? Math.max(0, tryParseNumber(r[convCol]) ?? 0) : 0,
      bounceRate: Math.max(0, Math.min(100, bounce)),
      revenue: revCol ? Math.max(0, tryParseNumber(r[revCol]) ?? 0) : 0,
    };
  });
}

export function normalizeOrderRows(rows: DataRow[]): NormalizedOrderRow[] {
  if (rows.length === 0) return [];
  const headers = Object.keys(rows[0]);

  const dateCol = findColumn(headers, ["order date", "created at", "date", "paid at", "processed at"]);
  const idCol = findColumn(headers, ["order id", "order number", "name", "id"]);
  const revCol = findColumn(headers, [
    "total price",
    "order value",
    "net sales",
    "gross sales",
    "total",
    "subtotal",
    "revenue",
    "amount",
  ]);
  const chCol = findColumn(headers, ["sales channel", "channel", "source", "utm source", "referring site"]);
  const custCol = findColumn(headers, ["customer type", "new vs returning", "segment"]);

  return rows.map((r, i) => {
    const rawCust = custCol ? String(r[custCol] ?? "").toLowerCase() : "";
    const customerType: NormalizedOrderRow["customerType"] = rawCust.includes("new")
      ? "new"
      : rawCust.includes("return") || rawCust.includes("repeat")
      ? "returning"
      : "unknown";
    return {
      date: dateCol ? normalizeDateCell(r[dateCol]) : new Date().toISOString().slice(0, 10),
      orderId: idCol ? String(r[idCol] ?? `ORD-${i + 1}`).trim() : `ORD-${i + 1}`,
      revenue: revCol ? Math.max(0, tryParseNumber(r[revCol]) ?? 0) : 0,
      channel: chCol ? String(r[chCol] ?? "Storefront").trim() || "Storefront" : "Storefront",
      customerType,
    };
  });
}

// ─────────────────────── Summary & WoW Engine ───────────────────────

function deltaObj(current: number, previous: number): MetricWithDelta {
  const deltaAbs = current - previous;
  const deltaPct = previous > 0 ? ((current - previous) / previous) * 100 : null;
  return { current, previous, deltaPct, deltaAbs };
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function computeMarketingSummary(
  data: {
    googleAds: NormalizedAdRow[];
    metaAds: NormalizedAdRow[];
    ga4: NormalizedGa4Row[];
    orders: NormalizedOrderRow[];
  },
  settings: MdiaSettings
): MarketingSummary {
  const allAds = [...data.googleAds, ...data.metaAds];
  const allDates = Array.from(
    new Set([
      ...allAds.map((r) => r.date),
      ...data.ga4.map((r) => r.date),
      ...data.orders.map((r) => r.date),
    ])
  )
    .filter(Boolean)
    .sort();

  const emptyDelta = deltaObj(0, 0);
  if (allDates.length === 0) {
    return {
      hasData: false,
      hasPreviousWeek: false,
      revenueSource: "none",
      currentStart: "",
      currentEnd: "",
      previousStart: "",
      previousEnd: "",
      totalDays: 0,
      kpis: {
        revenue: emptyDelta,
        spend: emptyDelta,
        adRevenue: emptyDelta,
        roas: emptyDelta,
        mer: emptyDelta,
        cpa: emptyDelta,
        conversions: emptyDelta,
        aov: emptyDelta,
      },
      daily: [],
      channels: [],
      campaigns: [],
      audiences: [],
      funnelPages: [],
    };
  }

  const maxDate = allDates[allDates.length - 1];
  const minDate = allDates[0];
  const spanDays =
    Math.round(
      (new Date(`${maxDate}T00:00:00`).getTime() - new Date(`${minDate}T00:00:00`).getTime()) /
        86400000
    ) + 1;

  // Use 7-day windows when >= 10 days exist; otherwise split available window in half if >= 2 days
  let currentStart: string;
  let currentEnd = maxDate;
  let previousStart = "";
  let previousEnd = "";
  let hasPreviousWeek = false;

  if (spanDays >= 10) {
    currentStart = addDays(maxDate, -6);
    previousEnd = addDays(currentStart, -1);
    previousStart = addDays(previousEnd, -6);
    hasPreviousWeek = true;
  } else if (spanDays >= 2) {
    const half = Math.ceil(spanDays / 2);
    currentStart = addDays(maxDate, -(half - 1));
    previousEnd = addDays(currentStart, -1);
    previousStart = minDate;
    hasPreviousWeek = true;
  } else {
    currentStart = minDate;
  }

  const inCurrent = (d: string) => d >= currentStart && d <= currentEnd;
  const inPrev = (d: string) => hasPreviousWeek && d >= previousStart && d <= previousEnd;

  const curAds = allAds.filter((r) => inCurrent(r.date));
  const prevAds = allAds.filter((r) => inPrev(r.date));
  const curOrders = data.orders.filter((r) => inCurrent(r.date));
  const prevOrders = data.orders.filter((r) => inPrev(r.date));
  const curGa4 = data.ga4.filter((r) => inCurrent(r.date));
  const prevGa4 = data.ga4.filter((r) => inPrev(r.date));

  const sumField = <T,>(arr: T[], fn: (x: T) => number) => arr.reduce((acc, x) => acc + fn(x), 0);

  const curSpend = sumField(curAds, (r) => r.spend);
  const prevSpend = sumField(prevAds, (r) => r.spend);
  const curAdRev = sumField(curAds, (r) => r.revenue);
  const prevAdRev = sumField(prevAds, (r) => r.revenue);
  const curAdConv = sumField(curAds, (r) => r.conversions);
  const prevAdConv = sumField(prevAds, (r) => r.conversions);

  const revenueSource: MarketingSummary["revenueSource"] =
    data.orders.length > 0 ? "store_orders" : allAds.length > 0 ? "ad_platforms" : "ga4";

  const curStoreRev =
    revenueSource === "store_orders"
      ? sumField(curOrders, (r) => r.revenue)
      : revenueSource === "ad_platforms"
      ? curAdRev
      : sumField(curGa4, (r) => r.revenue);
  const prevStoreRev =
    revenueSource === "store_orders"
      ? sumField(prevOrders, (r) => r.revenue)
      : revenueSource === "ad_platforms"
      ? prevAdRev
      : sumField(prevGa4, (r) => r.revenue);

  const curConv = revenueSource === "store_orders" && curOrders.length > 0 ? curOrders.length : curAdConv;
  const prevConv = revenueSource === "store_orders" && prevOrders.length > 0 ? prevOrders.length : prevAdConv;

  const curRoas = curSpend > 0 ? curAdRev / curSpend : 0;
  const prevRoas = prevSpend > 0 ? prevAdRev / prevSpend : 0;
  const curMer = curSpend > 0 ? curStoreRev / curSpend : 0;
  const prevMer = prevSpend > 0 ? prevStoreRev / prevSpend : 0;
  const curCpa = curConv > 0 ? curSpend / curConv : 0;
  const prevCpa = prevConv > 0 ? prevSpend / prevConv : 0;
  const curAov = curConv > 0 ? curStoreRev / curConv : 0;
  const prevAov = prevConv > 0 ? prevStoreRev / prevConv : 0;

  // Daily series (across all dates so trends look rich!)
  const dailyMap = new Map<string, DailyMarketingPoint>();
  const ensureDay = (d: string) => {
    let p = dailyMap.get(d);
    if (!p) {
      p = {
        date: d,
        label: formatShortDate(d),
        revenue: 0,
        adRevenue: 0,
        spend: 0,
        googleSpend: 0,
        metaSpend: 0,
        conversions: 0,
        roas: 0,
        mer: 0,
      };
      dailyMap.set(d, p);
    }
    return p;
  };

  for (const r of allAds) {
    const p = ensureDay(r.date);
    p.spend += r.spend;
    p.adRevenue += r.revenue;
    if (r.platform === "Google Ads") p.googleSpend += r.spend;
    else p.metaSpend += r.spend;
    p.conversions += r.conversions;
  }

  if (revenueSource === "store_orders") {
    for (const o of data.orders) {
      ensureDay(o.date).revenue += o.revenue;
    }
  } else if (revenueSource === "ad_platforms") {
    for (const r of allAds) {
      ensureDay(r.date).revenue += r.revenue;
    }
  } else {
    for (const g of data.ga4) {
      ensureDay(g.date).revenue += g.revenue;
    }
  }

  const daily = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({
      ...p,
      roas: p.spend > 0 ? p.adRevenue / p.spend : 0,
      mer: p.spend > 0 ? p.revenue / p.spend : 0,
    }));

  // Channels (current week)
  const channels = (["Google Ads", "Meta Ads"] as const)
    .map((platform) => {
      const rows = curAds.filter((r) => r.platform === platform);
      const spend = sumField(rows, (r) => r.spend);
      const revenue = sumField(rows, (r) => r.revenue);
      const conversions = sumField(rows, (r) => r.conversions);
      const clicks = sumField(rows, (r) => r.clicks);
      const impressions = sumField(rows, (r) => r.impressions);
      return {
        platform,
        spend,
        revenue,
        conversions,
        clicks,
        impressions,
        roas: spend > 0 ? revenue / spend : 0,
        cpa: conversions > 0 ? spend / conversions : 0,
        shareOfSpend: curSpend > 0 ? (spend / curSpend) * 100 : 0,
      };
    })
    .filter((c) => c.spend > 0 || c.revenue > 0);

  // Campaign rollup (current vs previous)
  const campMap = new Map<string, CampaignRollup>();
  const touchCamp = (r: NormalizedAdRow) => {
    const key = `${r.platform}::${r.campaign}`;
    let c = campMap.get(key);
    if (!c) {
      c = {
        key,
        platform: r.platform,
        campaign: r.campaign,
        audience: r.audience,
        spend: 0,
        prevSpend: 0,
        revenue: 0,
        prevRevenue: 0,
        conversions: 0,
        clicks: 0,
        impressions: 0,
        roas: 0,
        cpa: 0,
        ctr: 0,
        cvr: 0,
        status: "healthy",
      };
      campMap.set(key, c);
    }
    return c;
  };

  for (const r of curAds) {
    const c = touchCamp(r);
    c.spend += r.spend;
    c.revenue += r.revenue;
    c.conversions += r.conversions;
    c.clicks += r.clicks;
    c.impressions += r.impressions;
  }
  for (const r of prevAds) {
    const c = touchCamp(r);
    c.prevSpend += r.spend;
    c.prevRevenue += r.revenue;
  }

  const campaigns = Array.from(campMap.values())
    .filter((c) => c.spend > 0 || c.revenue > 0)
    .map((c) => {
      const roas = c.spend > 0 ? c.revenue / c.spend : 0;
      const cpa = c.conversions > 0 ? c.spend / c.conversions : c.spend;
      const ctr = c.impressions > 0 ? (c.clicks / c.impressions) * 100 : 0;
      const cvr = c.clicks > 0 ? (c.conversions / c.clicks) * 100 : 0;

      let status: CampaignRollup["status"] = "healthy";
      if (c.spend >= settings.minWasteThreshold * 0.5 && (roas < settings.targetRoas * 0.72 || c.conversions === 0)) {
        status = "waste";
      } else if (roas >= settings.targetRoas * 1.25 && c.conversions >= 5) {
        status = "scale";
      } else if (roas < settings.targetRoas || cpa > settings.targetCpa * 1.2) {
        status = "optimize";
      }

      return { ...c, roas, cpa, ctr, cvr, status };
    })
    .sort((a, b) => b.spend - a.spend);

  // Audience rollup (current week)
  const audMap = new Map<string, MarketingSummary["audiences"][number]>();
  for (const r of curAds) {
    const key = `${r.platform}::${r.audience}`;
    const existing = audMap.get(key) || {
      platform: r.platform,
      audience: r.audience,
      spend: 0,
      revenue: 0,
      conversions: 0,
      clicks: 0,
      roas: 0,
      cpa: 0,
      cvr: 0,
    };
    existing.spend += r.spend;
    existing.revenue += r.revenue;
    existing.conversions += r.conversions;
    existing.clicks += r.clicks;
    audMap.set(key, existing);
  }
  const audiences = Array.from(audMap.values())
    .map((a) => ({
      ...a,
      roas: a.spend > 0 ? a.revenue / a.spend : 0,
      cpa: a.conversions > 0 ? a.spend / a.conversions : a.spend,
      cvr: a.clicks > 0 ? (a.conversions / a.clicks) * 100 : 0,
    }))
    .sort((a, b) => b.spend - a.spend);

  // GA4 funnel pages (current week)
  const pageMap = new Map<
    string,
    { channel: string; landingPage: string; sessions: number; conversions: number; bounceSum: number; count: number; revenue: number }
  >();
  for (const g of curGa4) {
    const key = `${g.channel}::${g.landingPage}`;
    const p = pageMap.get(key) || {
      channel: g.channel,
      landingPage: g.landingPage,
      sessions: 0,
      conversions: 0,
      bounceSum: 0,
      count: 0,
      revenue: 0,
    };
    p.sessions += g.sessions;
    p.conversions += g.conversions;
    p.bounceSum += g.bounceRate;
    p.count += 1;
    p.revenue += g.revenue;
    pageMap.set(key, p);
  }
  const funnelPages = Array.from(pageMap.values())
    .map((p) => ({
      channel: p.channel,
      landingPage: p.landingPage,
      sessions: p.sessions,
      conversions: p.conversions,
      cvr: p.sessions > 0 ? (p.conversions / p.sessions) * 100 : 0,
      bounceRate: p.count > 0 ? p.bounceSum / p.count : 0,
      revenue: p.revenue,
    }))
    .sort((a, b) => b.sessions - a.sessions);

  return {
    hasData: true,
    hasPreviousWeek,
    revenueSource,
    currentStart,
    currentEnd,
    previousStart,
    previousEnd,
    totalDays: spanDays,
    kpis: {
      revenue: deltaObj(curStoreRev, prevStoreRev),
      spend: deltaObj(curSpend, prevSpend),
      adRevenue: deltaObj(curAdRev, prevAdRev),
      roas: deltaObj(curRoas, prevRoas),
      mer: deltaObj(curMer, prevMer),
      cpa: deltaObj(curCpa, prevCpa),
      conversions: deltaObj(curConv, prevConv),
      aov: deltaObj(curAov, prevAov),
    },
    daily,
    channels,
    campaigns,
    audiences,
    funnelPages,
  };
}

// ─────────────────────── Automated Opportunity Engine ───────────────────────

export function generateMarketingOpportunities(
  summary: MarketingSummary,
  settings: MdiaSettings
): MarketingOpportunity[] {
  if (!summary.hasData) return [];
  const ops: MarketingOpportunity[] = [];
  const cur = settings.currency;

  // 1. Wasting Campaigns
  for (const c of summary.campaigns) {
    if (c.status === "waste" && c.spend >= settings.minWasteThreshold * 0.4) {
      const wasteShare = c.roas < 1 ? 0.85 : Math.max(0.35, 1 - c.roas / settings.targetRoas);
      const savings = Math.round(c.spend * wasteShare);
      ops.push({
        id: `opp_waste_${c.platform}_${c.campaign}`.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase(),
        kind: "waste",
        title: `Pause or cut spend on ${c.campaign}`,
        platform: c.platform,
        campaign: c.campaign,
        audience: c.audience,
        finding: `${c.campaign} spent ${formatMoney(c.spend, cur)} this week at ${formatRatio(c.roas)} ROAS (below your ${formatRatio(settings.targetRoas)} target) with CPA of ${formatMoney(c.cpa, cur)}.`,
        evidence: `Spend ${formatMoney(c.spend, cur)} · Revenue ${formatMoney(c.revenue, cur)} · ${c.conversions} conversions · CVR ${c.cvr.toFixed(2)}%`,
        estimatedImpact: savings,
        impactType: "savings",
        confidence: c.spend >= settings.minWasteThreshold ? "High" : "Medium",
        recommendedAction: `Pause low-intent ad sets and reallocate ${formatMoney(savings, cur)}/week toward your highest-ROAS campaigns.`,
        status: "open",
      });
    }
  }

  // 2. Scaling Opportunities
  for (const c of summary.campaigns) {
    if (c.status === "scale") {
      const incrementalSpend = c.spend * 0.3;
      // Conservative 85% marginal efficiency factor for diminishing returns
      const projectedRevenue = Math.round(incrementalSpend * c.roas * 0.85);
      ops.push({
        id: `opp_scale_${c.platform}_${c.campaign}`.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase(),
        kind: "scale",
        title: `Scale winning campaign: ${c.campaign}`,
        platform: c.platform,
        campaign: c.campaign,
        audience: c.audience,
        finding: `${c.campaign} delivered ${formatRatio(c.roas)} ROAS (${((c.roas / settings.targetRoas - 1) * 100).toFixed(0)}% above target) with efficient CPA of ${formatMoney(c.cpa, cur)}.`,
        evidence: `Spend ${formatMoney(c.spend, cur)} · Revenue ${formatMoney(c.revenue, cur)} · ${c.conversions} conversions · CTR ${c.ctr.toFixed(2)}%`,
        estimatedImpact: projectedRevenue,
        impactType: "revenue",
        confidence: c.conversions >= 20 ? "High" : "Medium",
        recommendedAction: `Increase weekly budget by +30% (${formatMoney(incrementalSpend, cur)}) while monitoring CPA against ${formatMoney(settings.targetCpa, cur)}.`,
        status: "open",
      });
    }
  }

  // 3. Audience Targeting Problems
  const avgAudCvr =
    summary.audiences.reduce((acc, a) => acc + a.cvr, 0) / Math.max(1, summary.audiences.length);
  for (const a of summary.audiences) {
    if (
      a.spend >= settings.minWasteThreshold * 0.35 &&
      a.clicks >= 80 &&
      a.cvr < avgAudCvr * 0.65 &&
      a.roas < settings.targetRoas
    ) {
      const potentialSavings = Math.round(a.spend * 0.45);
      ops.push({
        id: `opp_aud_${a.platform}_${a.audience}`.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase(),
        kind: "audience",
        title: `Tighten audience targeting: ${a.audience}`,
        platform: a.platform,
        campaign: a.audience,
        audience: a.audience,
        finding: `Audience "${a.audience}" converts at ${a.cvr.toFixed(2)}% vs your ${avgAudCvr.toFixed(2)}% average, driving CPA up to ${formatMoney(a.cpa, cur)}.`,
        evidence: `Spend ${formatMoney(a.spend, cur)} · ${a.clicks.toLocaleString()} clicks · ${a.conversions} conversions · ROAS ${formatRatio(a.roas)}`,
        estimatedImpact: potentialSavings,
        impactType: "savings",
        confidence: a.clicks >= 300 ? "High" : "Medium",
        recommendedAction: `Exclude low-intent segments, test a 1%–2% lookalike from repeat buyers, and refresh top-of-funnel creative.`,
        status: "open",
      });
    }
  }

  // 4. Optimization (Moderate underperformers & GA4 funnel drop-offs)
  for (const c of summary.campaigns) {
    if (c.status === "optimize" && c.spend >= settings.minWasteThreshold * 0.3) {
      const gapRevenue = Math.round(Math.max(0, c.spend * settings.targetRoas - c.revenue) * 0.6);
      if (gapRevenue > 0) {
        ops.push({
          id: `opp_opt_${c.platform}_${c.campaign}`.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase(),
          kind: "optimization",
          title: `Optimize ${c.campaign} toward target ROAS`,
          platform: c.platform,
          campaign: c.campaign,
          audience: c.audience,
          finding: `${c.campaign} is below target efficiency at ${formatRatio(c.roas)} ROAS (target ${formatRatio(settings.targetRoas)}) and ${formatMoney(c.cpa, cur)} CPA.`,
          evidence: `Spend ${formatMoney(c.spend, cur)} · Revenue ${formatMoney(c.revenue, cur)} · CTR ${c.ctr.toFixed(2)}% · CVR ${c.cvr.toFixed(2)}%`,
          estimatedImpact: gapRevenue,
          impactType: "revenue",
          confidence: "Medium",
          recommendedAction: `A/B test landing page headline, prune poor placements, and tighten bid caps before scaling.`,
          status: "open",
        });
      }
    }
  }

  if (summary.funnelPages.length > 1) {
    const avgPageCvr =
      summary.funnelPages.reduce((acc, p) => acc + p.cvr, 0) / summary.funnelPages.length;
    for (const p of summary.funnelPages.slice(0, 8)) {
      if (p.sessions >= 300 && (p.bounceRate >= 60 || p.cvr < avgPageCvr * 0.6)) {
        const extraConv = Math.max(1, Math.round(p.sessions * (avgPageCvr - p.cvr) / 100 * 0.5));
        const estRev = Math.round(extraConv * (summary.kpis.aov.current || 1500));
        ops.push({
          id: `opp_ga4_${p.channel}_${p.landingPage}`.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase(),
          kind: "optimization",
          title: `Fix conversion drop-off on ${p.landingPage}`,
          platform: "GA4 Funnel",
          campaign: p.channel,
          audience: p.landingPage,
          finding: `${p.sessions.toLocaleString()} sessions landed on ${p.landingPage} via ${p.channel} with ${p.bounceRate.toFixed(0)}% bounce rate and ${p.cvr.toFixed(2)}% CVR.`,
          evidence: `Sessions ${p.sessions.toLocaleString()} · Conversions ${p.conversions} · Avg CVR ${avgPageCvr.toFixed(2)}%`,
          estimatedImpact: estRev,
          impactType: "revenue",
          confidence: p.sessions >= 800 ? "High" : "Medium",
          recommendedAction: `Run an A/B landing page test aligning hero offer with ad copy and simplifying mobile checkout CTA.`,
          status: "open",
        });
      }
    }
  }

  return ops.sort((a, b) => b.estimatedImpact - a.estimatedImpact);
}

// ─────────────────────── Statistical Experiment Evaluator ───────────────────────

function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const ax = Math.abs(x);
  const t = 1.0 / (1.0 + p * ax);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
  return sign * y;
}

export function evaluateExperiment(exp: MarketingExperiment): ExperimentEvaluation {
  const nA = Math.max(0, exp.variantASessions);
  const cA = Math.max(0, Math.min(nA, exp.variantAConversions));
  const nB = Math.max(0, exp.variantBSessions);
  const cB = Math.max(0, Math.min(nB, exp.variantBConversions));

  const cvrA = nA > 0 ? (cA / nA) * 100 : 0;
  const cvrB = nB > 0 ? (cB / nB) * 100 : 0;
  const cvrLiftPct = cvrA > 0 ? ((cvrB - cvrA) / cvrA) * 100 : null;
  const rpsA = nA > 0 ? exp.variantARevenue / nA : 0;
  const rpsB = nB > 0 ? exp.variantBRevenue / nB : 0;
  const revenueDelta = exp.variantBRevenue - exp.variantARevenue;

  if (nA < 30 || nB < 30) {
    return {
      cvrA,
      cvrB,
      cvrLiftPct,
      rpsA,
      rpsB,
      revenueDelta,
      pValue: null,
      confidencePct: null,
      verdict: "insufficient_data",
      summary: "Collect at least 30 sessions per variant to evaluate statistical significance.",
    };
  }

  const pPool = (cA + cB) / (nA + nB);
  const se = Math.sqrt(pPool * (1 - pPool) * (1 / nA + 1 / nB));
  if (se === 0) {
    return {
      cvrA,
      cvrB,
      cvrLiftPct,
      rpsA,
      rpsB,
      revenueDelta,
      pValue: 1,
      confidencePct: 0,
      verdict: "inconclusive",
      summary: "Variants have identical conversion rates so far.",
    };
  }

  const z = Math.abs(cB / nB - cA / nA) / se;
  const pValue = Math.max(0, Math.min(1, 1 - erf(z / Math.SQRT2)));
  const confidencePct = (1 - pValue) * 100;

  let verdict: ExperimentEvaluation["verdict"] = "inconclusive";
  let summary = `Difference is not yet statistically significant (${confidencePct.toFixed(0)}% confidence). Continue running test.`;

  if (pValue < 0.05) {
    if (cvrB > cvrA) {
      verdict = "winner_b";
      summary = `${exp.variantBName} outperforms ${exp.variantAName} by ${formatPct(cvrLiftPct)} at ${confidencePct.toFixed(1)}% confidence. Ready to roll out.`;
    } else {
      verdict = "winner_a";
      summary = `${exp.variantAName} outperforms ${exp.variantBName} at ${confidencePct.toFixed(1)}% confidence. Keep existing control.`;
    }
  }

  return { cvrA, cvrB, cvrLiftPct, rpsA, rpsB, revenueDelta, pValue, confidencePct, verdict, summary };
}

// ─────────────────────── Founder Weekly Text Report ───────────────────────

export function formatWeeklyFounderReport(
  summary: MarketingSummary,
  settings: MdiaSettings,
  opportunities: MarketingOpportunity[],
  experiments: MarketingExperiment[],
  decisions: MarketingDecision[]
): string {
  const cur = settings.currency;
  const openOps = opportunities.filter((o) => o.status === "open");
  const totalSavings = openOps.filter((o) => o.impactType === "savings").reduce((a, b) => a + b.estimatedImpact, 0);
  const totalUpside = openOps.filter((o) => o.impactType === "revenue").reduce((a, b) => a + b.estimatedImpact, 0);

  const lines: string[] = [
    `${settings.brandName} — Weekly Marketing Decision Report`,
    `Period: ${formatShortDate(summary.currentStart)} – ${formatShortDate(summary.currentEnd)}${summary.hasPreviousWeek ? ` (vs ${formatShortDate(summary.previousStart)} – ${formatShortDate(summary.previousEnd)})` : ""}`,
    ``,
    `PERFORMANCE SNAPSHOT`,
    `• Revenue: ${formatMoney(summary.kpis.revenue.current, cur)} (${formatPct(summary.kpis.revenue.deltaPct)} WoW)`,
    `• Ad Spend: ${formatMoney(summary.kpis.spend.current, cur)} (${formatPct(summary.kpis.spend.deltaPct)} WoW)`,
    `• ROAS: ${formatRatio(summary.kpis.roas.current)} (${formatPct(summary.kpis.roas.deltaPct)} WoW)`,
    `• MER: ${formatRatio(summary.kpis.mer.current)} (${formatPct(summary.kpis.mer.deltaPct)} WoW)`,
    `• CPA: ${formatMoney(summary.kpis.cpa.current, cur)} (${formatPct(summary.kpis.cpa.deltaPct)} WoW)`,
    ``,
    `CHANNEL MIX`,
    ...summary.channels.map(
      (ch) => `• ${ch.platform}: Spend ${formatMoney(ch.spend, cur)} | Revenue ${formatMoney(ch.revenue, cur)} | ROAS ${formatRatio(ch.roas)} | CPA ${formatMoney(ch.cpa, cur)}`
    ),
    ``,
    `OPEN OPPORTUNITIES (${openOps.length})`,
    `• Potential Savings: ${formatMoney(totalSavings, cur)}/week | Projected Upside: ${formatMoney(totalUpside, cur)}/week`,
    ...openOps.slice(0, 4).map((o) => `• [${o.kind.toUpperCase()}] ${o.title} (${formatMoney(o.estimatedImpact, cur)} ${o.impactType}, ${o.confidence} conf.)`),
    ``,
    `EXPERIMENTS (${experiments.length})`,
    ...(experiments.length === 0
      ? [`• No active experiments logged this week.`]
      : experiments.slice(0, 4).map((e) => {
          const ev = evaluateExperiment(e);
          return `• ${e.title} [${e.status}]: A ${ev.cvrA.toFixed(2)}% vs B ${ev.cvrB.toFixed(2)}% CVR (${ev.summary})`;
        })),
    ``,
    `DECISIONS MADE (${decisions.length})`,
    ...(decisions.length === 0
      ? [`• No decisions logged yet.`]
      : decisions.slice(0, 5).map((d) => `• ${d.title} [${d.status}] — Owner: ${d.owner} | Outcome: ${d.actualOutcome || d.impactRating}`)),
  ];

  return lines.join("\n");
}

// ─────────────────────── Optional Demo E-Commerce Generator ───────────────────────

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createDemoMarketingFiles(): Array<{
  name: string;
  fileName: string;
  sourceType: MarketingSourceType;
  rows: DataRow[];
}> {
  const rand = seededRandom(20261229);
  const today = new Date();
  const dates: string[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }

  const googleRows: DataRow[] = [];
  const metaRows: DataRow[] = [];
  const ga4Rows: DataRow[] = [];
  const orderRows: DataRow[] = [];

  // Target current week ≈ ₹3.6L total ad spend, ≈ ₹16.6L attributed ad revenue (~4.6x ROAS),
  // ≈ ₹18.4L total store revenue (~5.1x MER), ≈ 873 total orders (~₹412 CPA)
  const gCampaigns = [
    { name: "Search - Brand Exact", group: "Brand Keywords", prevSpend: 5200, curSpend: 5400, roas: 9.2, cpc: 11, cvr: 0.095 },
    { name: "Shopping - Bestsellers", group: "High-Margin SKUs", prevSpend: 9800, curSpend: 10800, roas: 5.8, cpc: 16, cvr: 0.055 },
    { name: "PMax - Core Catalog", group: "All Products Asset", prevSpend: 8600, curSpend: 9400, roas: 2.7, cpc: 19, cvr: 0.021 },
  ];

  const mCampaigns = [
    { name: "Meta - Dynamic Retargeting", adSet: "Cart Abandoners 14d", prevSpend: 5800, curSpend: 6200, roas: 7.4, cpm: 160, ctr: 0.028, cvr: 0.068 },
    { name: "Meta - Lookalike 1% Buyers", adSet: "LAL 1% Repeat Buyers", prevSpend: 9200, curSpend: 9800, roas: 3.9, cpm: 185, ctr: 0.019, cvr: 0.032 },
    { name: "Meta - Broad Prospecting Video", adSet: "Broad Interest 18-35", prevSpend: 9500, curSpend: 9800, roas: 1.55, cpm: 145, ctr: 0.009, cvr: 0.009 },
  ];

  let orderCounter = 10401;

  dates.forEach((date, idx) => {
    const isCurrentWeek = idx >= 7;
    const dayWave = 0.92 + rand() * 0.16;

    for (const c of gCampaigns) {
      const spend = Math.round((isCurrentWeek ? c.curSpend : c.prevSpend) * dayWave);
      const revMult = isCurrentWeek ? 1.04 : 0.96;
      const revenue = Math.round(spend * c.roas * revMult * (0.94 + rand() * 0.12));
      const clicks = Math.max(20, Math.round(spend / c.cpc));
      const impressions = Math.round(clicks / (0.042 + rand() * 0.02));
      const conversions = Math.max(1, Math.round(clicks * c.cvr * (isCurrentWeek ? 1.03 : 0.97)));
      googleRows.push({
        Date: date,
        Campaign: c.name,
        "Ad Group": c.group,
        Cost: spend,
        Impressions: impressions,
        Clicks: clicks,
        Conversions: conversions,
        "Conv. value": revenue,
      });
    }

    for (const c of mCampaigns) {
      const spend = Math.round((isCurrentWeek ? c.curSpend : c.prevSpend) * dayWave);
      const revMult = isCurrentWeek ? (c.roas > 3 ? 1.05 : 0.91) : 0.97;
      const revenue = Math.round(spend * c.roas * revMult * (0.92 + rand() * 0.16));
      const impressions = Math.round((spend / c.cpm) * 1000);
      const clicks = Math.max(18, Math.round(impressions * c.ctr));
      const conversions = Math.max(1, Math.round(clicks * c.cvr * (isCurrentWeek ? 1.02 : 0.98)));
      metaRows.push({
        Date: date,
        "Campaign name": c.name,
        "Ad set name": c.adSet,
        "Amount spent": spend,
        Impressions: impressions,
        "Link clicks": clicks,
        Purchases: conversions,
        "Purchase conversion value": revenue,
      });
    }

    // Inject 1 small realistic missing value for human-in-the-loop cleaning demo
    if (idx === 5) {
      metaRows[metaRows.length - 1]["Link clicks"] = null;
    }

    // GA4 rows
    const gaPages = [
      { ch: "Paid Search", page: "/collections/bestsellers", sess: 680, cvr: 4.8, bounce: 34 },
      { ch: "Paid Social", page: "/products/starter-kit", sess: 920, cvr: 1.4, bounce: 66 },
      { ch: "Organic Search", page: "/collections/all", sess: 510, cvr: 3.1, bounce: 42 },
      { ch: "Email", page: "/offers/vip-bundle", sess: 240, cvr: 6.2, bounce: 28 },
    ];
    for (const gp of gaPages) {
      const sessions = Math.round(gp.sess * dayWave * (isCurrentWeek ? 1.06 : 0.95));
      const users = Math.round(sessions * 0.87);
      const conv = Math.max(1, Math.round(sessions * (gp.cvr / 100)));
      const rev = Math.round(conv * (2050 + rand() * 200));
      ga4Rows.push({
        Date: date,
        "Session default channel group": gp.ch,
        "Landing page": gp.page,
        Sessions: sessions,
        "Total users": users,
        Conversions: conv,
        "Bounce rate": Number((gp.bounce + (rand() - 0.5) * 4).toFixed(1)),
        "Total revenue": rev,
      });
    }

    // Store orders (realistic AOV ~₹2,100, ~125 orders/day current week => ~₹18.4L/wk)
    const dailyOrders = Math.round((isCurrentWeek ? 125 : 112) * dayWave);
    for (let o = 0; o < dailyOrders; o++) {
      const aov = Math.round(1650 + rand() * 920);
      const chPick = rand();
      const channel =
        chPick < 0.38 ? "Google Ads" : chPick < 0.72 ? "Meta Ads" : chPick < 0.88 ? "Organic" : "Email / Direct";
      orderRows.push({
        "Order Date": date,
        "Order ID": `ORD-${orderCounter++}`,
        "Total Price": aov,
        "Sales Channel": channel,
        "Customer Type": rand() < 0.62 ? "New" : "Returning",
      });
    }
  });

  // 1 duplicate row in store orders so Data Health shows anomaly detection in action
  orderRows.push({ ...orderRows[12] });

  return [
    {
      name: "Google Ads Performance",
      fileName: "google_ads_campaigns_14d.csv",
      sourceType: "google_ads",
      rows: googleRows,
    },
    {
      name: "Meta Ads Manager Export",
      fileName: "meta_ads_adsets_14d.csv",
      sourceType: "meta_ads",
      rows: metaRows,
    },
    {
      name: "GA4 Traffic & Landing Pages",
      fileName: "ga4_landing_pages_14d.csv",
      sourceType: "ga4",
      rows: ga4Rows,
    },
    {
      name: "Shopify Store Orders",
      fileName: "store_orders_14d.csv",
      sourceType: "orders",
      rows: orderRows,
    },
  ];
}
