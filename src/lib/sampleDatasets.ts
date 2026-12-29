import { DataRow } from "../types/datapilot";

// Deterministic PRNG so sample datasets stay realistic and reproducible
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRetailSalesSampleRows(): DataRow[] {
  const rand = mulberry32(202604);
  const products = [
    { name: "Cloud Analytics Pro", category: "Software", baseRev: 4800, costRatio: 0.32 },
    { name: "Edge Sensor Kit", category: "Hardware", baseRev: 2600, costRatio: 0.58 },
    { name: "Workflow Studio", category: "Software", baseRev: 3400, costRatio: 0.28 },
    { name: "Smart Gateway X2", category: "Hardware", baseRev: 1950, costRatio: 0.62 },
    { name: "Enterprise Support Plan", category: "Services", baseRev: 5200, costRatio: 0.44 },
    { name: "Data Pipeline Add-on", category: "Software", baseRev: 2900, costRatio: 0.25 },
  ];
  const regionsClean = ["North", "South", "East", "West"];
  const regionMessyVariants: Record<string, string[]> = {
    North: ["North", "North", " north ", "NORTH", "Nroth"],
    South: ["South", "South", "south", "SOUTH "],
    East: ["East", "East", " east", "EAST"],
    West: ["West", "West", "west "],
  };
  const customers = [
    "Apex Logistics",
    "Meridian Health",
    "Harbor Retail",
    "Crestview Energy",
    "Nordic Foods",
    "Summit Manufacturing",
    "Alder Telecom",
    "Clearwater Bank",
    "Beacon Mobility",
    "Vantage Bio",
    "Keystone Freight",
    "Oakridge Media",
  ];
  const segments = ["Enterprise", "Mid-Market", "SMB"];

  const rows: DataRow[] = [];

  for (let i = 0; i < 232; i++) {
    const prod = products[Math.floor(rand() * products.length)];
    const baseRegion = regionsClean[Math.floor(rand() * regionsClean.length)];
    const regionPool = regionMessyVariants[baseRegion];
    const region = i % 7 === 0 ? regionPool[Math.floor(rand() * regionPool.length)] : baseRegion;

    // Distribute across 2025-07 to 2026-06 (12 months)
    const monthOffset = Math.floor(rand() * 12);
    const year = monthOffset < 6 ? 2025 : 2026;
    const month = monthOffset < 6 ? 7 + monthOffset : monthOffset - 5;
    const day = 1 + Math.floor(rand() * 27);
    const pad = (n: number) => String(n).padStart(2, "0");

    // Deliberate mixed date format on some rows
    const dateStr =
      i % 19 === 0
        ? `${pad(month)}/${pad(day)}/${year}`
        : `${year}-${pad(month)}-${pad(day)}`;

    const seasonalBoost = month >= 10 && month <= 12 ? 1.25 : month === 4 ? 0.86 : 1.0;
    const regionBoost = baseRegion === "North" && year === 2026 && month >= 4 ? 0.72 : 1.0;
    const growthBoost = year === 2026 ? 1.12 : 1.0;

    const units = 1 + Math.floor(rand() * 14);
    let revenue = Math.round(prod.baseRev * (0.65 + rand() * 0.85) * seasonalBoost * regionBoost * growthBoost * (0.4 + units * 0.12));
    let expenses = Math.round(revenue * (prod.costRatio + (rand() - 0.5) * 0.08));

    // Intentional high outliers for realistic outlier detection
    if (i === 18) revenue = 74500;
    if (i === 94) revenue = 62800;
    if (i === 165) revenue = 58200;

    const age = 24 + Math.floor(rand() * 38);
    const customer = customers[Math.floor(rand() * customers.length)];
    const segment = segments[Math.floor(rand() * segments.length)];
    const discountPct = Number((rand() * 18).toFixed(1));
    const satisfaction = Number((3.1 + rand() * 1.9).toFixed(1));

    // Intentional missing values
    const missingRev = i === 12 || i === 47 || i === 88 || i === 132 || i === 179 || i === 204;
    const missingAge = i % 15 === 3;
    const missingSatisfaction = i % 18 === 5;
    const missingRegion = i === 61 || i === 144;

    // Deliberate currency formatting on Revenue so type correction triggers cleanly
    const revenueCell = missingRev
      ? null
      : i % 3 === 0
      ? `$${revenue.toLocaleString("en-US")}.00`
      : revenue;

    const discountCell = i % 4 === 0 ? `${discountPct}%` : discountPct;

    rows.push({
      Order_ID: `ORD-${1001 + i}`,
      Order_Date: dateStr,
      Product: prod.name,
      Category: prod.category,
      Region: missingRegion ? null : region,
      Customer: customer,
      Segment: segment,
      Customer_Age: missingAge ? null : age,
      Units: units,
      Revenue: revenueCell,
      Expenses: expenses,
      Discount: discountCell,
      Satisfaction_Score: missingSatisfaction ? null : satisfaction,
      Renewed: i % 3 === 0 ? "Yes" : i % 3 === 1 ? "No" : "true",
    });
  }

  // Add 6 exact duplicate records for duplicate detection
  for (let d = 0; d < 6; d++) {
    rows.push({ ...rows[d * 17] });
  }

  // Add 2 rows with duplicate IDs but slightly altered revenue
  rows.push({
    ...rows[25],
    Revenue: 4120,
    Notes_Check: undefined,
  });
  rows.push({
    ...rows[52],
    Units: 9,
  });

  // Clean out undefined helper keys
  return rows.map((r) => {
    const clean: DataRow = {};
    Object.keys(r).forEach((k) => {
      if (k !== "Notes_Check") clean[k] = r[k];
    });
    return clean;
  });
}

export function createMarketingFunnelSampleRows(): DataRow[] {
  const rand = mulberry32(991042);
  const channels = ["Paid Search", "Organic SEO", "LinkedIn Ads", "Email Lifecycle", "Partner Referral", "Webinars"];
  const channelMessy: Record<string, string[]> = {
    "Paid Search": ["Paid Search", "paid search ", "PAID SEARCH"],
    "Organic SEO": ["Organic SEO", "organic seo", "Organik SEO"],
    "LinkedIn Ads": ["LinkedIn Ads", " linkedin ads"],
    "Email Lifecycle": ["Email Lifecycle", "Email Lifecycle"],
    "Partner Referral": ["Partner Referral"],
    Webinars: ["Webinars", "webinars "],
  };
  const campaigns = ["Q1 Demand Gen", "Product Launch", "Enterprise ABM", "Self-Serve Trial", "Annual Renewal"];
  const rows: DataRow[] = [];

  for (let i = 0; i < 168; i++) {
    const baseChannel = channels[Math.floor(rand() * channels.length)];
    const pool = channelMessy[baseChannel];
    const channel = i % 9 === 0 ? pool[Math.floor(rand() * pool.length)] : baseChannel;

    const monthOffset = Math.floor(rand() * 12);
    const year = monthOffset < 6 ? 2025 : 2026;
    const month = monthOffset < 6 ? 7 + monthOffset : monthOffset - 5;
    const day = 1 + Math.floor(rand() * 27);
    const pad = (n: number) => String(n).padStart(2, "0");

    const baseSpend =
      baseChannel === "Organic SEO" ? 1800 : baseChannel === "Paid Search" ? 9500 : baseChannel === "LinkedIn Ads" ? 11200 : 4200;
    const spend = Math.round(baseSpend * (0.6 + rand() * 0.9));
    const impressions = Math.round(spend * (18 + rand() * 22));
    const leads = Math.max(12, Math.round((spend / (baseChannel === "Email Lifecycle" ? 18 : 48)) * (0.7 + rand() * 0.7)));
    const convRate =
      baseChannel === "Partner Referral"
        ? 0.24
        : baseChannel === "Email Lifecycle"
        ? 0.19
        : baseChannel === "Organic SEO"
        ? 0.15
        : baseChannel === "Paid Search"
        ? 0.11
        : 0.09;
    const conversions = Math.max(1, Math.round(leads * (convRate + (rand() - 0.5) * 0.06)));
    let revenue = Math.round(conversions * (1650 + rand() * 850));

    if (i === 41) revenue = 185000;
    if (i === 112) revenue = 148000;

    rows.push({
      Campaign_ID: `CMP-${500 + i}`,
      Date: `${year}-${pad(month)}-${pad(day)}`,
      Channel: i % 29 === 0 ? null : channel,
      Campaign: campaigns[Math.floor(rand() * campaigns.length)],
      Ad_Spend: i % 23 === 0 ? null : spend,
      Impressions: impressions,
      Leads: leads,
      Conversions: i % 31 === 0 ? null : conversions,
      Attributed_Revenue: revenue,
      ROAS: Number((revenue / Math.max(spend, 1)).toFixed(2)),
    });
  }

  rows.push({ ...rows[8] });
  rows.push({ ...rows[34] });
  rows.push({ ...rows[77] });
  return rows;
}
