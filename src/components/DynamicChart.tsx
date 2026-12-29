import React, { useRef } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { ChartType } from "../types/datapilot";
import { formatMetricValue } from "../lib/queryEngine";

const CHART_COLORS = [
  "#2563EB",
  "#059669",
  "#D97706",
  "#4F46E5",
  "#0891B2",
  "#E11D48",
  "#7C3AED",
  "#64748B",
];

interface DynamicChartProps {
  chartType: ChartType;
  rows: Array<Record<string, string | number | null>>;
  xKey: string;
  yKey: string;
  xLabel?: string;
  yLabel?: string;
  unit?: string;
  height?: number;
  darkMode?: boolean;
  headlineFormatted?: string;
  title?: string;
}

export const DynamicChart: React.FC<DynamicChartProps> = ({
  chartType,
  rows,
  xKey,
  yKey,
  xLabel,
  yLabel,
  unit,
  height = 280,
  darkMode = false,
  headlineFormatted,
  title,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const axisColor = darkMode ? "#94A3B8" : "#64748B";
  const gridColor = darkMode ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)";
  const tooltipBg = darkMode ? "#0F172A" : "#FFFFFF";
  const tooltipBorder = darkMode ? "#334155" : "#E2E8F0";
  const tooltipText = darkMode ? "#F1F5F9" : "#0F172A";

  const tooltipStyle = {
    backgroundColor: tooltipBg,
    border: `1px solid ${tooltipBorder}`,
    borderRadius: "8px",
    color: tooltipText,
    fontSize: "12px",
    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
  };

  if (!rows || rows.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500 dark:text-slate-400"
        style={{ height }}
      >
        No data points match this view.
      </div>
    );
  }

  if (chartType === "kpi") {
    const val = Number(rows[0]?.[yKey] ?? 0);
    return (
      <div
        className="flex flex-col items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-800/40 px-6 text-center"
        style={{ height }}
      >
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
          {title || yLabel}
        </p>
        <p className="text-4xl font-display font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
          {headlineFormatted || formatMetricValue(val, unit)}
        </p>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Computed across active dataset version
        </p>
      </div>
    );
  }

  if (chartType === "table") {
    const cols = Object.keys(rows[0]);
    return (
      <div className="overflow-auto rounded-lg border border-slate-200 dark:border-slate-800" style={{ maxHeight: height }}>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 sticky top-0 border-b border-slate-200 dark:border-slate-700">
            <tr>
              {cols.map((c) => (
                <th key={c} className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.slice(0, 50).map((r, i) => (
              <tr key={i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                {cols.map((c) => {
                  const v = r[c];
                  const isNum = typeof v === "number";
                  return (
                    <td
                      key={c}
                      className={`px-3 py-2 whitespace-nowrap ${
                        isNum
                          ? "text-right font-mono tabular-nums text-slate-900 dark:text-slate-100"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {isNum
                        ? c === yKey
                          ? formatMetricValue(v, unit)
                          : v.toLocaleString()
                        : String(v ?? "—")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const fmtTick = (v: unknown) => {
    if (typeof v === "number") return formatMetricValue(v, unit);
    const s = String(v ?? "");
    return s.length > 14 ? `${s.slice(0, 13)}…` : s;
  };

  return (
    <div ref={containerRef} style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        {chartType === "line" ? (
          <LineChart data={rows} margin={{ top: 10, right: 18, left: 6, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey={xKey}
              tick={{ fill: axisColor, fontSize: 11 }}
              tickFormatter={fmtTick}
              axisLine={{ stroke: gridColor }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickFormatter={(v) => formatMetricValue(Number(v), unit)}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: unknown) => [formatMetricValue(Number(value), unit), yLabel || yKey]}
            />
            <Line
              type="monotone"
              dataKey={yKey}
              stroke="#2563EB"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "#2563EB" }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        ) : chartType === "area" ? (
          <AreaChart data={rows} margin={{ top: 10, right: 18, left: 6, bottom: 20 }}>
            <defs>
              <linearGradient id="dpAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey={xKey}
              tick={{ fill: axisColor, fontSize: 11 }}
              tickFormatter={fmtTick}
              axisLine={{ stroke: gridColor }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickFormatter={(v) => formatMetricValue(Number(v), unit)}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: unknown) => [formatMetricValue(Number(value), unit), yLabel || yKey]}
            />
            <Area
              type="monotone"
              dataKey={yKey}
              stroke="#2563EB"
              strokeWidth={2}
              fill="url(#dpAreaFill)"
            />
          </AreaChart>
        ) : chartType === "pie" || chartType === "donut" ? (
          <PieChart>
            <Pie
              data={rows.slice(0, 8)}
              dataKey={yKey}
              nameKey={xKey}
              cx="50%"
              cy="48%"
              innerRadius={chartType === "donut" ? "52%" : 0}
              outerRadius="78%"
              paddingAngle={2}
            >
              {rows.slice(0, 8).map((_, idx) => (
                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: unknown) => [formatMetricValue(Number(value), unit), yLabel || yKey]}
            />
            <Legend wrapperStyle={{ fontSize: "11px", color: axisColor }} />
          </PieChart>
        ) : chartType === "scatter" ? (
          <ScatterChart margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
            <XAxis
              type="number"
              dataKey={xKey}
              name={xLabel || xKey}
              tick={{ fill: axisColor, fontSize: 11 }}
              axisLine={{ stroke: gridColor }}
            />
            <YAxis
              type="number"
              dataKey={yKey}
              name={yLabel || yKey}
              tick={{ fill: axisColor, fontSize: 11 }}
              axisLine={false}
              width={64}
            />
            <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: "3 3" }} />
            <Scatter name={`${xLabel} vs ${yLabel}`} data={rows} fill="#2563EB" fillOpacity={0.72} />
          </ScatterChart>
        ) : (
          <BarChart data={rows.slice(0, 18)} margin={{ top: 10, right: 16, left: 6, bottom: 26 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey={xKey}
              tick={{ fill: axisColor, fontSize: 11 }}
              tickFormatter={fmtTick}
              axisLine={{ stroke: gridColor }}
              tickLine={false}
              interval={0}
              angle={rows.length > 6 ? -22 : 0}
              textAnchor={rows.length > 6 ? "end" : "middle"}
              height={rows.length > 6 ? 48 : 28}
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickFormatter={(v) => formatMetricValue(Number(v), unit)}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: unknown) => [formatMetricValue(Number(value), unit), yLabel || yKey]}
            />
            <Bar
              dataKey={yKey}
              fill={chartType === "histogram" ? "#4F46E5" : "#2563EB"}
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};
