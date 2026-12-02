import { useState, useEffect } from "react";
import {
  Server, Database, RefreshCw, CheckCircle, Cpu, HardDrive,
} from "lucide-react";
import adminApi from "../../services/adminApi";
import {
  GaugeMeter,
  HorizontalBreakdownChart,
  ChartInsight,
} from "../../components/admin/AdminCharts";

function EnvRow({ label, ok, tooltip }) {
  return (
    <div style={{ display: "flex", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--admin-border)" }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{label}</div>
        {tooltip && <div className="text-muted" style={{ fontSize: 11 }}>{tooltip}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {ok === true && (
          <>
            <span className="health-dot ok" />
            <span style={{ color: "var(--admin-green)", fontSize: 12, fontWeight: 700 }}>Configured</span>
          </>
        )}
        {ok === false && (
          <>
            <span className="health-dot err" />
            <span style={{ color: "var(--admin-red)", fontSize: 12, fontWeight: 700 }}>Missing</span>
          </>
        )}
      </div>
    </div>
  );
}

function formatUptime(s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${m}m ${sec}s`;
}

export default function AdminSystem() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSystemHealth();
      setData(res.health);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const h = data || {};
  const env = h.env || {};
  const cols = h.collections || {};

  const sysUsedMem = h.systemTotalMemMB && h.systemFreeMemMB != null
    ? Math.max(0, h.systemTotalMemMB - h.systemFreeMemMB)
    : 0;

  const collectionItems = [
    { label: "Users", value: cols.users || 0, color: "#8b5a2b" },
    { label: "Workspaces", value: cols.workspaces || 0, color: "#2e7d4f" },
    { label: "AI Chats", value: cols.chats || 0, color: "#3b6e9c" },
    { label: "Announcements", value: cols.announcements || 0, color: "#b7791f" },
  ];

  const envConfiguredCount = Object.entries(env).filter(
    ([k, v]) => k !== "nodeEnv" && v === true
  ).length;

  return (
    <>
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          System Health &amp; Diagnostics
          <span className="admin-topbar-sub">Runtime telemetry, memory gauges, DB status &amp; env checks</span>
        </div>
        <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={fetchData} disabled={loading}>
          <RefreshCw size={13} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <div className="admin-page">
        {/* Top metrics */}
        <div className="admin-stats-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))" }}>
          {[
            { label: "Server Uptime", value: h.uptimeSeconds != null ? formatUptime(h.uptimeSeconds) : "—", color: "#2e7d4f", sub: "since last restart" },
            { label: "Process RSS", value: h.memoryMB ? `${h.memoryMB} MB` : "—", color: "#3b6e9c", sub: `Heap: ${h.heapUsedMB || 0} / ${h.heapTotalMB || 0} MB` },
            { label: "Node Runtime", value: h.nodeVersion || "—", color: "#8b5a2b", sub: h.platform || "server host" },
            { label: "Environment", value: env.nodeEnv || "—", color: env.nodeEnv === "production" ? "#2e7d4f" : "#b7791f", sub: `${envConfiguredCount}/6 keys configured` },
            { label: "CPU Cores", value: h.cpuCount ?? "—", color: "#7d4e8d", sub: h.loadAvg ? `Load: ${h.loadAvg.join(" / ")}` : "load average" },
          ].map((s) => (
            <div className="admin-stat-card" key={s.label}>
              <div className="admin-stat-label">{s.label}</div>
              <div className="admin-stat-value" style={{ color: s.color, fontSize: 20 }}>{s.value}</div>
              <div className="admin-stat-sub">{s.sub}</div>
            </div>
          ))}
        </div>

        {/* Resource Gauges & DB Collections */}
        <div className="grid-2">
          <div className="admin-card">
            <div className="admin-card-header">
              <div>
                <div className="admin-card-title">
                  <Cpu size={15} /> Memory &amp; Heap Utilization
                </div>
                <div className="admin-card-subtitle">
                  Live V8 JavaScript heap allocation and host RAM utilization gauges.
                </div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <GaugeMeter
                value={h.heapUsedMB || 0}
                max={h.heapTotalMB || 100}
                label="V8 Heap Used"
                unit="MB"
                color="#8b5a2b"
              />
              <GaugeMeter
                value={sysUsedMem}
                max={h.systemTotalMemMB || 100}
                label="Host RAM Used"
                unit="MB"
                color="#3b6e9c"
              />
            </div>
            <ChartInsight title="Memory Health">
              Left gauge tracks Node.js <strong>V8 heap</strong> consumption ({h.heapUsedMB || 0} MB used of {h.heapTotalMB || 0} MB allocated). Right gauge shows overall host RAM pressure.
            </ChartInsight>
          </div>

          <div className="admin-card">
            <div className="admin-card-header">
              <div>
                <div className="admin-card-title">
                  <HardDrive size={15} /> MongoDB Collection Footprint
                </div>
                <div className="admin-card-subtitle">
                  Document counts across primary platform collections in MongoDB.
                </div>
              </div>
              {h.dbStatus === "connected" ? (
                <span className="badge badge-green">Connected</span>
              ) : (
                <span className="badge badge-red">DB Error</span>
              )}
            </div>
            <HorizontalBreakdownChart items={collectionItems} />
            <ChartInsight title="Database Status">
              Server time: <strong>{h.serverTime ? new Date(h.serverTime).toLocaleString("en-IN") : "—"}</strong>. Shows relative record volume across Users, Workspaces, AI Chats, and Announcements.
            </ChartInsight>
          </div>
        </div>

        <div className="grid-2">
          {/* Environment Variables */}
          <div className="admin-card">
            <div className="admin-card-title">
              <Server size={15} /> Environment &amp; Integration Readiness
            </div>
            <EnvRow label="Razorpay" ok={env.razorpay} tooltip="RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET" />
            <EnvRow label="Cloudflare R2" ok={env.r2} tooltip="CLOUDFLARE_R2_ACCOUNT_ID + ACCESS_KEY_ID + SECRET_ACCESS_KEY" />
            <EnvRow label="Redis" ok={env.redis} tooltip="REDIS_URL" />
            <EnvRow label="OpenAI API" ok={env.openai} tooltip="OPENAI_API_KEY" />
            <EnvRow label="Gemini API" ok={env.gemini} tooltip="GEMINI_API_KEY" />
            <EnvRow label="JWT Secret" ok={env.jwtSecret} tooltip="JWT_SECRET" />
          </div>

          {/* Quick Reference */}
          <div className="admin-card">
            <div className="admin-card-title">
              <Database size={15} /> Admin API Endpoint Reference
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 18px", fontSize: 13 }}>
              {[
                ["Admin API base", "/api/admin (JWT required)"],
                ["Overview endpoint", "GET /api/admin/overview"],
                ["User list", "GET /api/admin/users"],
                ["Toggle admin role", "PATCH /api/admin/users/:id/toggle-admin"],
                ["Subscriptions", "GET /api/admin/subscriptions"],
                ["Extend plan", "PATCH /api/admin/subscriptions/:id/extend"],
                ["Workspaces", "GET /api/admin/workspaces"],
                ["Analytics", "GET /api/admin/analytics"],
                ["Announcements", "GET/POST /api/admin/announcements"],
                ["Public banners", "GET /api/admin/announcements/active"],
              ].map(([label, val]) => (
                <div key={label} style={{ padding: "6px 0", borderBottom: "1px solid var(--admin-border)" }}>
                  <div className="text-muted" style={{ fontSize: 11 }}>{label}</div>
                  <div style={{ fontFamily: "monospace", fontSize: 12, color: "var(--admin-accent)", marginTop: 2 }}>
                    {val}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
