import { useState, useMemo } from "react";

/**
 * Helper to fill missing calendar days so single-day data renders as a proper
 * time-series chart instead of a single stretched bar.
 */
export function fillDailySeries(raw = [], days = 14) {
  const map = new Map();
  raw.forEach((d) => {
    if (d?._id) map.set(d._id, Number(d.count || 0));
  });

  // If raw has dates outside the last `days` window (e.g. custom filter), include them
  const today = new Date();
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(today.getTime() - i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    result.push({
      date: key,
      label: dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      count: map.get(key) || 0,
    });
  }

  // If filtered mode returned dates older than `days`, fall back to sorted raw
  const hasAnyInWindow = result.some((r) => r.count > 0);
  if (!hasAnyInWindow && raw.length > 0) {
    return raw.map((d) => {
      const dt = new Date(`${d._id}T00:00:00`);
      return {
        date: d._id,
        label: isNaN(dt.getTime())
          ? d._id
          : dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        count: Number(d.count || 0),
      };
    });
  }

  return result;
}

/**
 * Interactive SVG Bar + Area Trend Chart with axes, gridlines, and hover tooltip.
 */
export function TrendBarAreaChart({
  data = [],
  days = 14,
  color = "#8b5a2b",
  secondaryData = null,
  secondaryColor = "#2e7d4f",
  primaryLabel = "Signups",
  secondaryLabel = "Workspaces",
  height = 210,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const series = useMemo(() => {
    const primary = fillDailySeries(data, days);
    if (!secondaryData) return primary.map((p) => ({ ...p, secondary: 0 }));
    const secMap = new Map((secondaryData || []).map((d) => [d._id, Number(d.count || 0)]));
    return primary.map((p) => ({ ...p, secondary: secMap.get(p.date) || 0 }));
  }, [data, secondaryData, days]);

  const maxVal = Math.max(
    1,
    ...series.map((s) => Math.max(s.count, s.secondary || 0))
  );
  // Nice rounded Y max
  const yMax = maxVal <= 4 ? 4 : Math.ceil(maxVal * 1.2);
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const W = 640;
  const H = height;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const step = plotW / Math.max(series.length, 1);
  const barW = Math.max(6, Math.min(22, step * 0.56));

  const getY = (val) => padT + plotH - (val / yMax) * plotH;

  // Build smooth polyline for primary trend
  const linePoints = series
    .map((s, i) => `${padL + i * step + step / 2},${getY(s.count)}`)
    .join(" ");

  const areaPoints =
    series.length > 0
      ? `${padL + step / 2},${padT + plotH} ${linePoints} ${
          padL + (series.length - 1) * step + step / 2
        },${padT + plotH}`
      : "";

  const totalPrimary = series.reduce((acc, s) => acc + s.count, 0);
  const peak = series.reduce((best, s) => (s.count > best.count ? s : best), {
    count: 0,
    label: "—",
  });
  const avg = series.length ? (totalPrimary / series.length).toFixed(1) : "0.0";

  const activePoint = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div>
      <div style={{ position: "relative", width: "100%" }}>
        {activePoint && (
          <div
            style={{
              position: "absolute",
              top: 4,
              right: 10,
              background: "#2c1e16",
              color: "#fffaf5",
              padding: "5px 10px",
              borderRadius: 7,
              fontSize: 11,
              fontWeight: 600,
              zIndex: 5,
              pointerEvents: "none",
              boxShadow: "0 4px 12px rgba(44,30,22,0.2)",
            }}
          >
            {activePoint.date}: {activePoint.count} {primaryLabel}
            {secondaryData ? ` • ${activePoint.secondary} ${secondaryLabel}` : ""}
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="brownAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y-Axis Labels */}
          {yTicks.map((t) => {
            const y = getY(t);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#e3d6c8"
                  strokeDasharray={t === 0 ? undefined : "4 4"}
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#7c6658"
                  fontWeight="600"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {/* Area under primary curve */}
          {series.length > 1 && (
            <polygon points={areaPoints} fill="url(#brownAreaGrad)" />
          )}

          {/* Bars */}
          {series.map((s, i) => {
            const cx = padL + i * step + step / 2;
            const barH = Math.max(s.count > 0 ? 4 : 0, (s.count / yMax) * plotH);
            const secH = secondaryData
              ? Math.max(s.secondary > 0 ? 4 : 0, (s.secondary / yMax) * plotH)
              : 0;
            const isHover = hoverIdx === i;

            return (
              <g
                key={s.date}
                onMouseEnter={() => setHoverIdx(i)}
                style={{ cursor: "pointer" }}
              >
                {/* Invisible full-column hit target */}
                <rect
                  x={padL + i * step}
                  y={padT}
                  width={step}
                  height={plotH}
                  fill={isHover ? "rgba(139, 90, 43, 0.06)" : "transparent"}
                  rx="4"
                />
                {/* Primary bar */}
                <rect
                  x={secondaryData ? cx - barW * 0.55 : cx - barW / 2}
                  y={padT + plotH - barH}
                  width={secondaryData ? barW * 0.5 : barW}
                  height={barH}
                  rx="3"
                  fill={color}
                  opacity={isHover ? 1 : 0.84}
                />
                {/* Secondary bar if provided */}
                {secondaryData && (
                  <rect
                    x={cx + barW * 0.05}
                    y={padT + plotH - secH}
                    width={barW * 0.5}
                    height={secH}
                    rx="3"
                    fill={secondaryColor}
                    opacity={isHover ? 1 : 0.8}
                  />
                )}
                {/* X-axis tick label (show every Nth to prevent crowding) */}
                {(series.length <= 10 || i % Math.ceil(series.length / 7) === 0 || i === series.length - 1) && (
                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#7c6658"
                  >
                    {s.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Trend line overlay */}
          {series.length > 1 && (
            <polyline
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinejoin="round"
              points={linePoints}
              opacity="0.85"
            />
          )}
        </svg>
      </div>

      {/* Legend & Quick Metrics */}
      <div className="admin-chart-metrics-row">
        <span className="admin-chart-metric-pill">
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
          {primaryLabel}: <strong>{totalPrimary}</strong>
        </span>
        {secondaryData && (
          <span className="admin-chart-metric-pill">
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: secondaryColor }} />
            {secondaryLabel}: <strong>{series.reduce((a, b) => a + b.secondary, 0)}</strong>
          </span>
        )}
        <span className="admin-chart-metric-pill">Daily Avg: <strong>{avg}</strong></span>
        <span className="admin-chart-metric-pill">Peak: <strong>{peak.count}</strong> ({peak.label})</span>
      </div>
    </div>
  );
}

/**
 * Interactive SVG Donut Chart with center total & percentage legend.
 */
export function DonutChart({ items = [], centerLabel = "Total" }) {
  const [hovered, setHovered] = useState(null);
  const total = items.reduce((sum, item) => sum + (item.value || 0), 0);

  const size = 148;
  const strokeW = 22;
  const r = (size - strokeW) / 2;
  const circ = 2 * Math.PI * r;

  let offset = 0;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
      <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Base track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#efe7de"
            strokeWidth={strokeW}
          />
          {total > 0 &&
            items.map((item, idx) => {
              const frac = (item.value || 0) / total;
              const dash = frac * circ;
              const segOffset = -offset;
              offset += dash;
              const isHover = hovered === idx;

              return (
                <circle
                  key={item.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={isHover ? strokeW + 4 : strokeW}
                  strokeDasharray={`${dash} ${circ - dash}`}
                  strokeDashoffset={segOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  style={{ transition: "stroke-width 0.15s ease", cursor: "pointer" }}
                  onMouseEnter={() => setHovered(idx)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
        </svg>

        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--admin-text)", lineHeight: 1 }}>
            {hovered !== null ? items[hovered]?.value ?? 0 : total}
          </div>
          <div style={{ fontSize: 11, color: "var(--admin-muted)", marginTop: 3 }}>
            {hovered !== null ? items[hovered]?.label : centerLabel}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 160, display: "flex", flexDirection: "column", gap: 10 }}>
        {items.map((item, idx) => {
          const pct = total ? Math.round(((item.value || 0) / total) * 100) : 0;
          return (
            <div
              key={item.label}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "6px 10px",
                borderRadius: 8,
                background: hovered === idx ? "var(--admin-surface2)" : "transparent",
                cursor: "pointer",
                transition: "background 0.15s",
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: item.color,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--admin-text)", flex: 1 }}>
                {item.label}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--admin-text)" }}>
                {item.value ?? 0}
              </span>
              <span style={{ fontSize: 11, color: "var(--admin-muted)", width: 38, textAlign: "right" }}>
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Horizontal Breakdown Bar Chart for categorical comparisons.
 */
export function HorizontalBreakdownChart({ items = [], emptyText = "No data available" }) {
  if (!items.length) {
    return <div className="admin-empty" style={{ padding: 20 }}>{emptyText}</div>;
  }

  const total = items.reduce((s, i) => s + (i.value || 0), 0);
  const max = Math.max(1, ...items.map((i) => i.value || 0));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {items.map((item) => {
        const pctOfMax = Math.round(((item.value || 0) / max) * 100);
        const share = total ? Math.round(((item.value || 0) / total) * 100) : 0;
        return (
          <div key={item.label}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
              <span style={{ fontWeight: 600, color: "var(--admin-text)" }}>{item.label}</span>
              <span style={{ color: "var(--admin-muted)" }}>
                <strong style={{ color: "var(--admin-text)" }}>{item.value ?? 0}</strong> ({share}%)
              </span>
            </div>
            <div className="admin-progress-track">
              <div
                className="admin-progress-fill"
                style={{
                  width: `${pctOfMax}%`,
                  background: item.color || "var(--admin-accent)",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Semi-circular SVG Gauge for Resource / Memory Utilization.
 */
export function GaugeMeter({ value = 0, max = 100, label = "Usage", unit = "%", color = "#8b5a2b" }) {
  const pct = Math.min(100, Math.max(0, max ? (value / max) * 100 : 0));
  const r = 56;
  const circ = Math.PI * r;
  const dash = (pct / 100) * circ;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 0" }}>
      <svg width="150" height="90" viewBox="0 0 150 90">
        <path
          d="M 19 76 A 56 56 0 0 1 131 76"
          fill="none"
          stroke="#efe7de"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 19 76 A 56 56 0 0 1 131 76"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
        />
        <text x="75" y="64" textAnchor="middle" fontSize="20" fontWeight="800" fill="#2c1e16">
          {Math.round(pct)}%
        </text>
        <text x="75" y="80" textAnchor="middle" fontSize="10" fill="#7c6658">
          {value}{unit} / {max}{unit}
        </text>
      </svg>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--admin-text-sec)", marginTop: 2 }}>
        {label}
      </div>
    </div>
  );
}

/**
 * Standardized Chart Description / Insight Box.
 */
export function ChartInsight({ title = "What this shows", children }) {
  return (
    <div className="admin-chart-insight">
      <strong>{title}:</strong> {children}
    </div>
  );
}
