import PptxGenJS from "pptxgenjs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  DatasetRecord,
  DecisionRecord,
  InsightItem,
  SavedChart,
} from "../types/datapilot";
import { profileDataset } from "./dataEngine";
import { computeAdaptiveKPIs } from "./insightsEngine";

export type DeckTheme = "executive_light" | "slate_dark" | "cobalt_modern";

export interface DeckOptions {
  title: string;
  theme: DeckTheme;
  audience: "Founder" | "Manager" | "Analyst" | "Investor";
  detailLevel: "concise" | "standard" | "detailed";
  slideCount: number; // 6 to 10
  selectedChartIds: string[];
  selectedInsightIds: string[];
  narrative?: {
    executiveSummaryBullets: string[];
    overallConclusion: string;
    opportunities: string[];
    risks: string[];
    nextSteps: string[];
  };
}

interface ThemePalette {
  bg: string;
  cardBg: string;
  accent: string;
  accentSoft: string;
  ink: string;
  muted: string;
  border: string;
  coverBg: string;
  coverInk: string;
  coverMuted: string;
  chartColors: string[];
}

function getPalette(theme: DeckTheme): ThemePalette {
  if (theme === "slate_dark") {
    return {
      bg: "0F172A",
      cardBg: "1E293B",
      accent: "3B82F6",
      accentSoft: "1D4ED8",
      ink: "F8FAFC",
      muted: "94A3B8",
      border: "334155",
      coverBg: "020617",
      coverInk: "F8FAFC",
      coverMuted: "94A3B8",
      chartColors: ["3B82F6", "10B981", "F59E0B", "6366F1", "EC4899"],
    };
  }
  if (theme === "cobalt_modern") {
    return {
      bg: "F8FAFC",
      cardBg: "FFFFFF",
      accent: "1D4ED8",
      accentSoft: "DBEAFE",
      ink: "0F172A",
      muted: "475569",
      border: "CBD5E1",
      coverBg: "1E3A8A",
      coverInk: "FFFFFF",
      coverMuted: "BFDBFE",
      chartColors: ["1D4ED8", "0284C7", "0F766E", "D97706", "6366F1"],
    };
  }
  return {
    bg: "FFFFFF",
    cardBg: "F8FAFC",
    accent: "2563EB",
    accentSoft: "EFF6FF",
    ink: "0F172A",
    muted: "64748B",
    border: "E2E8F0",
    coverBg: "0F172A",
    coverInk: "FFFFFF",
    coverMuted: "CBD5E1",
    chartColors: ["2563EB", "059669", "D97706", "4F46E5", "64748B"],
  };
}

function addSlideHeader(slide: PptxGenJS.Slide, p: ThemePalette, title: string, kicker: string) {
  slide.background = { color: p.bg };
  slide.addText(kicker.toUpperCase(), {
    x: 0.6,
    y: 0.35,
    w: 8.5,
    h: 0.25,
    fontSize: 9,
    bold: true,
    color: p.accent,
    fontFace: "Calibri",
  });
  slide.addText(title, {
    x: 0.6,
    y: 0.58,
    w: 8.8,
    h: 0.45,
    fontSize: 22,
    bold: true,
    color: p.ink,
    fontFace: "Calibri",
  });
  slide.addShape("line", {
    x: 0.6,
    y: 1.08,
    w: 8.8,
    h: 0,
    line: { color: p.border, width: 1 },
  });
}

function addFooter(slide: PptxGenJS.Slide, p: ThemePalette, datasetName: string, slideNum: number) {
  slide.addText(`MDIA  ·  ${datasetName}`, {
    x: 0.6,
    y: 5.2,
    w: 7,
    h: 0.25,
    fontSize: 8.5,
    color: p.muted,
    fontFace: "Calibri",
  });
  slide.addText(String(slideNum), {
    x: 8.8,
    y: 5.2,
    w: 0.6,
    h: 0.25,
    fontSize: 8.5,
    color: p.muted,
    align: "right",
    fontFace: "Calibri",
  });
}

export async function generateExecutivePptx(
  dataset: DatasetRecord,
  charts: SavedChart[],
  insights: InsightItem[],
  decisions: DecisionRecord[],
  options: DeckOptions
): Promise<string> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = "MDIA";
  pptx.title = options.title;

  const p = getPalette(options.theme);
  const currentVersion = dataset.versions.find((v) => v.version === dataset.currentVersion) || dataset.versions[dataset.versions.length - 1];
  const currentRows = currentVersion?.rows || dataset.rawRows;
  const currentProfile = profileDataset(currentRows);
  const rawProfile = dataset.rawProfile;
  const kpis = computeAdaptiveKPIs(currentRows, currentProfile);

  const selectedInsights = insights.filter((i) => options.selectedInsightIds.includes(i.id));
  const useInsights = selectedInsights.length > 0 ? selectedInsights : insights.slice(0, 6);
  const selectedCharts = charts.filter((c) => options.selectedChartIds.includes(c.id));

  const approvedOps = dataset.proposals.filter((pr) => pr.status === "approved").length;
  const rejectedOps = dataset.proposals.filter((pr) => pr.status === "rejected").length;
  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  let slideIdx = 1;

  // Slide 1: Executive Cover
  const s1 = pptx.addSlide();
  s1.background = { color: p.coverBg };
  s1.addText("DATAPILOT AI  ·  EXECUTIVE BRIEFING", {
    x: 0.75,
    y: 1.5,
    w: 8.5,
    h: 0.35,
    fontSize: 10,
    bold: true,
    color: p.accent,
    fontFace: "Calibri",
  });
  s1.addText(options.title, {
    x: 0.75,
    y: 1.95,
    w: 8.4,
    h: 1.2,
    fontSize: 34,
    bold: true,
    color: p.coverInk,
    fontFace: "Calibri",
  });
  s1.addShape("rect", {
    x: 0.75,
    y: 3.35,
    w: 1.4,
    h: 0.06,
    fill: { color: p.accent },
  });
  s1.addText(
    `Dataset: ${dataset.name} (v${dataset.currentVersion})   ·   Audience: ${options.audience}\nGenerated: ${dateStr}   ·   Records Analyzed: ${currentProfile.rowCount.toLocaleString()}`,
    {
      x: 0.75,
      y: 3.65,
      w: 8.4,
      h: 0.85,
      fontSize: 12,
      color: p.coverMuted,
      lineSpacingMultiple: 1.4,
      fontFace: "Calibri",
    }
  );

  // Slide 2: Executive Summary
  const s2 = pptx.addSlide();
  addSlideHeader(s2, p, "Executive Summary", "01. Overview");
  const bullets =
    options.narrative?.executiveSummaryBullets?.slice(0, 4) ||
    [
      `Analyzed ${currentProfile.rowCount.toLocaleString()} verified records across ${currentProfile.columnCount} columns in ${dataset.name}.`,
      `Data quality score moved from ${rawProfile.quality.overallScore}/100 to ${currentProfile.quality.overallScore}/100 after ${approvedOps} approved cleaning operations.`,
      ...useInsights.slice(0, 2).map((i) => `${i.title}: ${i.finding.slice(0, 120)}`),
    ];

  s2.addText(
    bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
    {
      x: 0.6,
      y: 1.35,
      w: 8.8,
      h: 2.35,
      fontSize: 13.5,
      color: p.ink,
      lineSpacingMultiple: 1.35,
      fontFace: "Calibri",
    }
  );

  const conclusion =
    options.narrative?.overallConclusion ||
    `Primary focus: translate the highest-confidence verified findings into tracked business decisions and monitor outcome KPIs over the next cycle.`;

  s2.addShape("roundRect", {
    x: 0.6,
    y: 3.9,
    w: 8.8,
    h: 0.95,
    rectRadius: 0.08,
    fill: { color: p.cardBg },
    line: { color: p.border, width: 1 },
  });
  s2.addText("Bottom Line", {
    x: 0.85,
    y: 4.02,
    w: 4,
    h: 0.25,
    fontSize: 10,
    bold: true,
    color: p.accent,
  });
  s2.addText(conclusion, {
    x: 0.85,
    y: 4.26,
    w: 8.3,
    h: 0.5,
    fontSize: 11.5,
    color: p.ink,
  });
  addFooter(s2, p, dataset.name, ++slideIdx);

  // Slide 3: Dataset Overview
  const s3 = pptx.addSlide();
  addSlideHeader(s3, p, "Dataset Overview & Composition", "02. Data Foundation");
  const overviewCards = [
    { label: "Total Records", value: currentProfile.rowCount.toLocaleString() },
    { label: "Columns", value: String(currentProfile.columnCount) },
    { label: "Quality Score", value: `${currentProfile.quality.overallScore}/100` },
    { label: "Missing Cells", value: `${currentProfile.missingPct.toFixed(1)}%` },
  ];
  overviewCards.forEach((c, i) => {
    const x = 0.6 + i * 2.25;
    s3.addShape("roundRect", {
      x,
      y: 1.35,
      w: 2.05,
      h: 1.05,
      rectRadius: 0.06,
      fill: { color: p.cardBg },
      line: { color: p.border, width: 1 },
    });
    s3.addText(c.label, { x: x + 0.18, y: 1.5, w: 1.7, h: 0.25, fontSize: 10, color: p.muted });
    s3.addText(c.value, { x: x + 0.18, y: 1.78, w: 1.7, h: 0.45, fontSize: 22, bold: true, color: p.ink });
  });

  const schemaRows: PptxGenJS.TableRow[] = [
    [
      { text: "Column", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
      { text: "Detected Type", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
      { text: "Missing %", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
      { text: "Unique Values", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
    ],
    ...currentProfile.columns.slice(0, 7).map((col) => [
      { text: col.name, options: { color: p.ink, fill: { color: p.cardBg } } },
      { text: col.type, options: { color: p.muted, fill: { color: p.cardBg } } },
      { text: `${col.missingPct.toFixed(1)}%`, options: { color: p.ink, fill: { color: p.cardBg } } },
      { text: col.uniqueCount.toLocaleString(), options: { color: p.ink, fill: { color: p.cardBg } } },
    ]),
  ];
  s3.addTable(schemaRows, {
    x: 0.6,
    y: 2.65,
    w: 8.8,
    fontSize: 10,
    border: { pt: 0.5, color: p.border },
    colW: [3.2, 2.0, 1.8, 1.8],
  });
  addFooter(s3, p, dataset.name, ++slideIdx);

  // Slide 4: Preprocessing Summary (Before vs After)
  const s4 = pptx.addSlide();
  addSlideHeader(s4, p, "Data Preprocessing & Audit Summary", "03. Data Lineage");
  const cleanTable: PptxGenJS.TableRow[] = [
    [
      { text: "Metric", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
      { text: "Raw Uploaded Data", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
      { text: `Current Version (v${dataset.currentVersion})`, options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
    ],
    [
      { text: "Data Quality Score", options: { color: p.ink } },
      { text: `${rawProfile.quality.overallScore} / 100`, options: { color: p.muted } },
      { text: `${currentProfile.quality.overallScore} / 100`, options: { bold: true, color: "059669" } },
    ],
    [
      { text: "Missing Values", options: { color: p.ink } },
      { text: `${rawProfile.missingCellCount} (${rawProfile.missingPct.toFixed(1)}%)`, options: { color: p.muted } },
      { text: `${currentProfile.missingCellCount} (${currentProfile.missingPct.toFixed(1)}%)`, options: { color: p.ink } },
    ],
    [
      { text: "Exact Duplicate Rows", options: { color: p.ink } },
      { text: String(rawProfile.exactDuplicateCount), options: { color: p.muted } },
      { text: String(currentProfile.exactDuplicateCount), options: { color: p.ink } },
    ],
    [
      { text: "IQR Outlier Cells", options: { color: p.ink } },
      { text: String(rawProfile.outlierCellCount), options: { color: p.muted } },
      { text: String(currentProfile.outlierCellCount), options: { color: p.ink } },
    ],
    [
      { text: "Human Approvals", options: { color: p.ink } },
      { text: "—", options: { color: p.muted } },
      { text: `${approvedOps} Approved  ·  ${rejectedOps} Rejected`, options: { color: p.ink } },
    ],
  ];
  s4.addTable(cleanTable, {
    x: 0.6,
    y: 1.4,
    w: 5.5,
    fontSize: 10.5,
    border: { pt: 0.5, color: p.border },
    colW: [2.2, 1.65, 1.65],
  });

  // Editable Native Bar Chart: Before vs After Quality Breakdown
  s4.addChart(
    pptx.ChartType.bar,
    [
      {
        name: "Raw Data",
        labels: ["Completeness", "Uniqueness", "Consistency", "Outliers"],
        values: [
          rawProfile.quality.completenessScore,
          rawProfile.quality.uniquenessScore,
          rawProfile.quality.consistencyScore,
          rawProfile.quality.outlierScore,
        ],
      },
      {
        name: `Version v${dataset.currentVersion}`,
        labels: ["Completeness", "Uniqueness", "Consistency", "Outliers"],
        values: [
          currentProfile.quality.completenessScore,
          currentProfile.quality.uniquenessScore,
          currentProfile.quality.consistencyScore,
          currentProfile.quality.outlierScore,
        ],
      },
    ],
    {
      x: 6.3,
      y: 1.4,
      w: 3.1,
      h: 3.0,
      barDir: "col",
      chartColors: ["94A3B8", p.accent],
      showLegend: true,
      legendPos: "b",
      valAxisMaxVal: 100,
      catAxisLabelColor: p.muted,
      valAxisLabelColor: p.muted,
    }
  );
  s4.addText(
    "Methodology: Completeness (35%) · Uniqueness (25%) · Consistency (20%) · Outlier Stability (20%). All destructive edits require explicit human approval.",
    { x: 0.6, y: 4.55, w: 8.8, h: 0.4, fontSize: 9.5, color: p.muted, italic: true }
  );
  addFooter(s4, p, dataset.name, ++slideIdx);

  // Slide 5: KPIs
  const s5 = pptx.addSlide();
  addSlideHeader(s5, p, "Key Performance Indicators", "04. Business Performance");
  kpis.forEach((k, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 0.6 + col * 4.5;
    const y = 1.45 + row * 1.65;
    s5.addShape("roundRect", {
      x,
      y,
      w: 4.25,
      h: 1.4,
      rectRadius: 0.08,
      fill: { color: p.cardBg },
      line: { color: p.border, width: 1 },
    });
    s5.addText(k.label, { x: x + 0.3, y: y + 0.22, w: 3.6, h: 0.3, fontSize: 11, color: p.muted });
    s5.addText(k.value, { x: x + 0.3, y: y + 0.52, w: 3.6, h: 0.5, fontSize: 28, bold: true, color: p.ink });
    s5.addText(k.delta ? `${k.delta}  ·  ${k.subtext}` : k.subtext, {
      x: x + 0.3,
      y: y + 1.03,
      w: 3.6,
      h: 0.25,
      fontSize: 9.5,
      color: k.deltaPositive === false ? "DC2626" : p.muted,
    });
  });
  addFooter(s5, p, dataset.name, ++slideIdx);

  // Slide 6: Performance Analysis (Editable PowerPoint Chart)
  if (options.slideCount >= 6) {
    const s6 = pptx.addSlide();
    const chartData = selectedCharts[0];
    addSlideHeader(
      s6,
      p,
      chartData ? chartData.title : "Segment Performance Analysis",
      "05. Performance Analysis"
    );

    if (chartData && chartData.rows.length > 0) {
      const topRows = chartData.rows.slice(0, 10);
      const pptxType =
        chartData.chartType === "line" || chartData.chartType === "area"
          ? pptx.ChartType.line
          : chartData.chartType === "pie" || chartData.chartType === "donut"
          ? pptx.ChartType.pie
          : pptx.ChartType.bar;

      s6.addChart(
        pptxType,
        [
          {
            name: chartData.yLabel,
            labels: topRows.map((r) => String(r[chartData.xKey] ?? "")),
            values: topRows.map((r) => Number(r[chartData.yKey] ?? 0)),
          },
        ],
        {
          x: 0.6,
          y: 1.35,
          w: 8.8,
          h: 3.05,
          chartColors: p.chartColors,
          showLegend: pptxType === pptx.ChartType.pie,
          catAxisLabelColor: p.muted,
          valAxisLabelColor: p.muted,
          showValue: topRows.length <= 8,
        }
      );
      s6.addText(chartData.explanation.slice(0, 220), {
        x: 0.6,
        y: 4.5,
        w: 8.8,
        h: 0.5,
        fontSize: 10.5,
        color: p.muted,
      });
    } else {
      // Auto-build chart directly from primary categorical & numeric column
      const cat = currentProfile.categoricalColumns[0];
      const metric = currentProfile.potentialTargetColumn || currentProfile.numericColumns[0];
      if (cat && metric) {
        const totals = new Map<string, number>();
        currentRows.forEach((r) => {
          const k = String(r[cat] ?? "Missing").trim();
          const v = Number(String(r[metric] ?? 0).replace(/[^0-9.-]/g, "")) || 0;
          totals.set(k, (totals.get(k) || 0) + v);
        });
        const sorted = Array.from(totals.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8);
        s6.addChart(
          pptx.ChartType.bar,
          [
            {
              name: metric,
              labels: sorted.map(([l]) => l),
              values: sorted.map(([, v]) => Math.round(v)),
            },
          ],
          {
            x: 0.6,
            y: 1.35,
            w: 8.8,
            h: 3.15,
            chartColors: [p.accent],
            catAxisLabelColor: p.muted,
            valAxisLabelColor: p.muted,
            showValue: true,
          }
        );
        s6.addText(`Total ${metric} aggregated by ${cat} across ${currentProfile.rowCount} records.`, {
          x: 0.6,
          y: 4.58,
          w: 8.8,
          h: 0.35,
          fontSize: 10.5,
          color: p.muted,
        });
      }
    }
    addFooter(s6, p, dataset.name, ++slideIdx);
  }

  // Slide 7: Important Insights
  if (options.slideCount >= 7) {
    const s7 = pptx.addSlide();
    addSlideHeader(s7, p, "Key Findings & Statistical Insights", "06. Discovery");
    useInsights.slice(0, 4).forEach((ins, idx) => {
      const y = 1.35 + idx * 0.92;
      s7.addShape("roundRect", {
        x: 0.6,
        y,
        w: 8.8,
        h: 0.8,
        rectRadius: 0.05,
        fill: { color: p.cardBg },
        line: { color: p.border, width: 1 },
      });
      s7.addText(`${ins.title}   ·   Confidence: ${ins.confidence}`, {
        x: 0.8,
        y: y + 0.1,
        w: 8.4,
        h: 0.25,
        fontSize: 11,
        bold: true,
        color: p.accent,
      });
      s7.addText(ins.finding.slice(0, 175), {
        x: 0.8,
        y: y + 0.36,
        w: 8.4,
        h: 0.36,
        fontSize: 10,
        color: p.ink,
      });
    });
    addFooter(s7, p, dataset.name, ++slideIdx);
  }

  // Slide 8: Opportunities & Risks
  if (options.slideCount >= 8) {
    const s8 = pptx.addSlide();
    addSlideHeader(s8, p, "Opportunities & Potential Risks", "07. Strategic Assessment");
    const opps =
      options.narrative?.opportunities?.slice(0, 3) ||
      useInsights.filter((i) => i.category === "opportunity" || i.category === "trend").slice(0, 3).map((i) => i.finding.slice(0, 120));
    const risks =
      options.narrative?.risks?.slice(0, 3) ||
      useInsights.filter((i) => i.category === "risk" || i.category === "anomaly").slice(0, 3).map((i) => i.finding.slice(0, 120));

    s8.addShape("roundRect", {
      x: 0.6,
      y: 1.4,
      w: 4.25,
      h: 3.3,
      rectRadius: 0.08,
      fill: { color: p.cardBg },
      line: { color: p.border, width: 1 },
    });
    s8.addText("Opportunities", { x: 0.85, y: 1.6, w: 3.7, h: 0.3, fontSize: 13, bold: true, color: "059669" });
    s8.addText(
      (opps.length > 0 ? opps : ["Expand focus on top-performing segments identified in the dataset."]).map((o) => ({
        text: o,
        options: { bullet: true, breakLine: true },
      })),
      { x: 0.85, y: 2.0, w: 3.75, h: 2.5, fontSize: 11, color: p.ink, lineSpacingMultiple: 1.3 }
    );

    s8.addShape("roundRect", {
      x: 5.15,
      y: 1.4,
      w: 4.25,
      h: 3.3,
      rectRadius: 0.08,
      fill: { color: p.cardBg },
      line: { color: p.border, width: 1 },
    });
    s8.addText("Risks & Watch Items", { x: 5.4, y: 1.6, w: 3.7, h: 0.3, fontSize: 13, bold: true, color: "D97706" });
    s8.addText(
      (risks.length > 0 ? risks : ["Monitor outliers and lagging segments for variance before forecasting."]).map((r) => ({
        text: r,
        options: { bullet: true, breakLine: true },
      })),
      { x: 5.4, y: 2.0, w: 3.75, h: 2.5, fontSize: 11, color: p.ink, lineSpacingMultiple: 1.3 }
    );
    addFooter(s8, p, dataset.name, ++slideIdx);
  }

  // Slide 9: Recommendations
  if (options.slideCount >= 9) {
    const s9 = pptx.addSlide();
    addSlideHeader(s9, p, "Recommended Actions", "08. Decision Plan");
    const recRows: PptxGenJS.TableRow[] = [
      [
        { text: "Priority Insight", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
        { text: "Recommended Action", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
        { text: "Confidence", options: { bold: true, fill: { color: p.accent }, color: "FFFFFF" } },
      ],
      ...useInsights.slice(0, 5).map((i) => [
        { text: i.title, options: { bold: true, color: p.ink, fill: { color: p.cardBg } } },
        { text: i.recommendedAction.slice(0, 140), options: { color: p.ink, fill: { color: p.cardBg } } },
        { text: i.confidence, options: { color: p.accent, fill: { color: p.cardBg } } },
      ]),
    ];
    s9.addTable(recRows, {
      x: 0.6,
      y: 1.4,
      w: 8.8,
      fontSize: 10,
      border: { pt: 0.5, color: p.border },
      colW: [2.5, 5.1, 1.2],
    });
    addFooter(s9, p, dataset.name, ++slideIdx);
  }

  // Slide 10: Conclusion & Next Steps
  if (options.slideCount >= 10) {
    const s10 = pptx.addSlide();
    addSlideHeader(s10, p, "Conclusion & Next Steps", "09. Execution Roadmap");
    const steps =
      options.narrative?.nextSteps?.slice(0, 4) ||
      [
        ...decisions.slice(0, 2).map((d) => `${d.title} (Owner: ${d.owner || "Unassigned"}, Status: ${d.status})`),
        "Approve or reject remaining pending preprocessing proposals to finalize dataset lineage.",
        "Assign owners and target metrics for accepted recommendations inside the Decisions tracker.",
        "Re-upload next period's extract to measure decision outcomes against current baseline KPIs.",
      ].slice(0, 4);

    s10.addText("Summary Conclusion", { x: 0.6, y: 1.35, w: 8.8, h: 0.3, fontSize: 12, bold: true, color: p.accent });
    s10.addText(conclusion, { x: 0.6, y: 1.68, w: 8.8, h: 0.75, fontSize: 13, color: p.ink });

    s10.addText("Immediate Next Steps", { x: 0.6, y: 2.65, w: 8.8, h: 0.3, fontSize: 12, bold: true, color: p.accent });
    s10.addText(
      steps.map((st, idx) => ({ text: `${idx + 1}.  ${st}`, options: { breakLine: true } })),
      {
        x: 0.6,
        y: 3.05,
        w: 8.8,
        h: 1.9,
        fontSize: 12,
        color: p.ink,
        lineSpacingMultiple: 1.45,
      }
    );
    addFooter(s10, p, dataset.name, ++slideIdx);
  }

  const fileName = `${options.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 45)}_MDIA.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}

export function generateExecutivePdf(
  dataset: DatasetRecord,
  insights: InsightItem[],
  decisions: DecisionRecord[],
  options: DeckOptions
): string {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const currentVersion = dataset.versions.find((v) => v.version === dataset.currentVersion) || dataset.versions[dataset.versions.length - 1];
  const currentRows = currentVersion?.rows || dataset.rawRows;
  const currentProfile = profileDataset(currentRows);
  const kpis = computeAdaptiveKPIs(currentRows, currentProfile);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595.28, 108, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text("DATAPILOT AI  ·  EXECUTIVE REPORT", 40, 38);
  doc.setFontSize(22);
  doc.text(options.title.slice(0, 48), 40, 68);
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Dataset: ${dataset.name} (v${dataset.currentVersion}) · Audience: ${options.audience} · ${new Date().toLocaleDateString()}`,
    40,
    90
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text("1. Key Performance Indicators", 40, 140);

  autoTable(doc, {
    startY: 152,
    head: [["Metric", "Value", "Context"]],
    body: kpis.map((k) => [k.label, k.value, k.delta ? `${k.delta} · ${k.subtext}` : k.subtext]),
    theme: "grid",
    headStyles: { fillColor: [37, 99, 235] },
    margin: { left: 40, right: 40 },
  });

  let y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 260;
  doc.setFontSize(14);
  doc.text("2. Data Quality & Preprocessing Summary", 40, y + 32);
  autoTable(doc, {
    startY: y + 44,
    head: [["Dimension", "Raw Uploaded", `Current (v${dataset.currentVersion})`]],
    body: [
      ["Overall Quality Score", `${dataset.rawProfile.quality.overallScore}/100`, `${currentProfile.quality.overallScore}/100`],
      ["Rows", String(dataset.rawProfile.rowCount), String(currentProfile.rowCount)],
      ["Missing %", `${dataset.rawProfile.missingPct.toFixed(1)}%`, `${currentProfile.missingPct.toFixed(1)}%`],
      ["Exact Duplicates", String(dataset.rawProfile.exactDuplicateCount), String(currentProfile.exactDuplicateCount)],
      ["IQR Outliers", String(dataset.rawProfile.outlierCellCount), String(currentProfile.outlierCellCount)],
    ],
    theme: "grid",
    headStyles: { fillColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 420;
  doc.setFontSize(14);
  doc.text("3. Verified Insights & Recommendations", 40, y + 32);
  autoTable(doc, {
    startY: y + 44,
    head: [["Insight", "Confidence", "Recommended Action"]],
    body: insights.slice(0, 6).map((i) => [i.title, i.confidence, i.recommendedAction]),
    theme: "striped",
    headStyles: { fillColor: [37, 99, 235] },
    margin: { left: 40, right: 40 },
    styles: { fontSize: 9 },
  });

  if (decisions.length > 0) {
    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 600;
    if (y > 680) {
      doc.addPage();
      y = 40;
    }
    doc.setFontSize(14);
    doc.text("4. Tracked Business Decisions", 40, y + 32);
    autoTable(doc, {
      startY: y + 44,
      head: [["Decision", "Owner", "Status", "Target"]],
      body: decisions.slice(0, 6).map((d) => [d.title, d.owner || "—", d.status, d.targetValue || "—"]),
      theme: "grid",
      headStyles: { fillColor: [15, 23, 42] },
      margin: { left: 40, right: 40 },
      styles: { fontSize: 9 },
    });
  }

  const fileName = `${options.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 45)}_Report.pdf`;
  doc.save(fileName);
  return fileName;
}
