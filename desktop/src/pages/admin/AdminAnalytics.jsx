import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart2, Zap, Mic, TrendingUp, Activity,
  RefreshCw, Shield, FolderOpen, KeyRound,
} from "lucide-react";
import adminApi from "../../services/adminApi";
import {
  DonutChart,
  HorizontalBreakdownChart,
  ChartInsight,
} from "../../components/admin/AdminCharts";

function LeaderboardTable({ title, icon: Icon, users, valueKey, lifetimeKey, onRowClick }) {
  return (
    <div className="admin-table-wrap">
      <div className="admin-table-header">
        <div className="admin-table-title">
          <Icon size={14} /> {title}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="admin-table">
          <thead>
            <tr>
              <th>#</th>
              <th>User</th>
              <th>Plan</th>
              <th>Today</th>
              {lifetimeKey && <th>Lifetime</th>}
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={lifetimeKey ? 5 : 4} className="admin-empty">
                  No usage recorded yet
                </td>
              </tr>
            ) : (
              users.map((u, i) => (
                <tr
                  key={u._id}
                  onClick={() => onRowClick?.(u._id)}
                  style={{ cursor: onRowClick ? "pointer" : "default" }}
                >
                  <td className="text-muted">{i + 1}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>
                      {u.firstName} {u.lastName}
                    </div>
                    <div className="text-muted">{u.email}</div>
                  </td>
                  <td>
                    <span className={`badge badge-${u.plan}`}>{u.plan}</span>
                  </td>
                  <td style={{ fontWeight: 700, color: "var(--admin-accent)" }}>
                    {u[valueKey]?.count || 0}
                  </td>
                  {lifetimeKey && (
                    <td className="text-muted">{u[valueKey]?.lifetimeCount ?? 0}</td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminAnalytics() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    adminApi
      .getAnalytics()
      .then((r) => setData(r.analytics))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const a = data || {};

  const planUsageItems = (a.planUsageBreakdown || []).map((p) => ({
    label: `${(p._id || "free").toUpperCase()} Tier (${p.users} active users)`,
    value: p.totalAi || 0,
    color: p._id === "ultra" ? "#7d4e8d" : p._id === "pro" ? "#3b6e9c" : "#8b5a2b",
  }));

  const authItems = [
    { label: "Google OAuth", value: a.authBreakdown?.google || 0, color: "#3b6e9c" },
    { label: "GitHub OAuth", value: a.authBreakdown?.github || 0, color: "#2c1e16" },
    { label: "Email & Password", value: a.authBreakdown?.email || 0, color: "#8b5a2b" },
  ];

  const workspaceTypeItems = (a.workspaceTypes || []).map((w, idx) => {
    const palette = ["#8b5a2b", "#2e7d4f", "#3b6e9c", "#b7791f", "#7d4e8d"];
    return {
      label: (w._id || "general").toUpperCase(),
      value: w.count || 0,
      color: palette[idx % palette.length],
    };
  });

  const aiVsVocaItems = [
    { label: "AI Code & Chat (Lifetime)", value: a.totalAiLifetime || 0, color: "#8b5a2b" },
    { label: "Voca Voice Commands (Lifetime)", value: a.totalVocaLifetime || 0, color: "#c96428" },
  ];

  const r2Synced = a.r2SyncStats?.synced || 0;
  const r2Total = a.r2SyncStats?.total || 0;
  const r2Pct = r2Total ? Math.round((r2Synced / r2Total) * 100) : 0;

  return (
    <>
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          AI &amp; Voca Analytics
          <span className="admin-topbar-sub">Feature adoption, quota pressure &amp; authentication mix</span>
        </div>
        <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={load} disabled={loading}>
          <RefreshCw size={13} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <div className="admin-page">
        <div className="admin-section-intro">
          <div>
            <div className="admin-section-intro-title">Usage Telemetry &amp; Quota Intelligence</div>
            <div className="admin-section-intro-desc">
              Analyze how users interact with AI Chat and Voca Voice, which subscription tiers consume the most compute, and where users hit daily rate limits.
            </div>
          </div>
        </div>

        {loading ? (
          <div className="admin-loading">
            <Activity size={16} className="spin" /> Loading analytics…
          </div>
        ) : (
          <>
            {/* KPIs */}
            <div className="admin-stats-grid">
              {[
                { label: "AI Chats Today", value: a.aiUsageToday, color: "#8b5a2b", icon: Zap, sub: "prompts processed today" },
                { label: "Voca Today", value: a.vocaUsageToday, color: "#c96428", icon: Mic, sub: "voice commands today" },
                { label: "Total AI (Lifetime)", value: a.totalAiLifetime, color: "#3b6e9c", icon: TrendingUp, sub: "cumulative AI prompts" },
                { label: "Total Voca (Lifetime)", value: a.totalVocaLifetime, color: "#7d4e8d", icon: Activity, sub: "cumulative voice actions" },
              ].map((s) => (
                <div className="admin-stat-card" key={s.label}>
                  <div className="admin-stat-top">
                    <div className="admin-stat-label">{s.label}</div>
                    <div className="admin-stat-icon" style={{ background: `${s.color}18` }}>
                      <s.icon size={16} style={{ color: s.color }} />
                    </div>
                  </div>
                  <div className="admin-stat-value">{(s.value ?? 0).toLocaleString()}</div>
                  <div className="admin-stat-sub">{s.sub}</div>
                </div>
              ))}
            </div>

            {/* Charts Row 1: AI vs Voca Mix + Auth Providers */}
            <div className="grid-2">
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-title">
                      <Zap size={15} /> AI Chat vs Voca Voice Mix (Lifetime)
                    </div>
                    <div className="admin-card-subtitle">
                      Proportional adoption of text-based AI coding assistance versus hands-free Voca voice commands.
                    </div>
                  </div>
                </div>
                <DonutChart items={aiVsVocaItems} centerLabel="Total Calls" />
                <ChartInsight title="Adoption Insight">
                  Compares total cumulative <strong>AI Chat</strong> requests against <strong>Voca Voice</strong> commands. A higher Voca share indicates strong engagement with voice-driven IDE workflows.
                </ChartInsight>
              </div>

              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-title">
                      <KeyRound size={15} /> Authentication Provider Breakdown
                    </div>
                    <div className="admin-card-subtitle">
                      Distribution of user sign-in methods across Google OAuth, GitHub OAuth, and Email/Password.
                    </div>
                  </div>
                </div>
                <DonutChart items={authItems} centerLabel="Auth Links" />
                <ChartInsight title="Identity Insight">
                  Shows which login channels users prefer. Note that a single user who links both Google and GitHub will count toward each connected provider.
                </ChartInsight>
              </div>
            </div>

            {/* Charts Row 2: Per-Plan AI Usage + Workspace Types & R2 Sync */}
            <div className="grid-2">
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-title">
                      <BarChart2 size={15} /> Per-Plan AI Usage Today
                    </div>
                    <div className="admin-card-subtitle">
                      Total AI chat volume segmented by user subscription tier for today.
                    </div>
                  </div>
                </div>
                <HorizontalBreakdownChart
                  items={planUsageItems}
                  emptyText="No AI usage recorded today across any tier."
                />
                <ChartInsight title="Compute Allocation">
                  Highlights which plan tier is driving today&apos;s AI inference load. Compare against active user counts to spot heavy-usage cohorts.
                </ChartInsight>
              </div>

              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-title">
                      <FolderOpen size={15} /> Workspace Categories &amp; Cloud Sync
                    </div>
                    <div className="admin-card-subtitle">
                      Breakdown of workspace templates/types and Cloudflare R2 cloud synchronization coverage.
                    </div>
                  </div>
                  <span className="badge badge-green">{r2Pct}% R2 Synced</span>
                </div>
                <HorizontalBreakdownChart
                  items={workspaceTypeItems}
                  emptyText="No workspaces created yet."
                />
                <ChartInsight title="Storage &amp; Sync">
                  <strong>{r2Synced}</strong> of <strong>{r2Total}</strong> workspaces ({r2Pct}%) have synced at least once to Cloudflare R2 object storage.
                </ChartInsight>
              </div>
            </div>

            {/* Users who hit limit today */}
            <div className="admin-table-wrap">
              <div className="admin-table-header">
                <div className="admin-table-title">
                  <Shield size={14} /> Daily Quota Saturation (Users at AI Limit Today)
                </div>
              </div>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Plan Tier</th>
                    <th>Daily AI Limit</th>
                    <th>Users at Limit Today</th>
                    <th>Upgrade Signal</th>
                  </tr>
                </thead>
                <tbody>
                  {(a.usersHitAiLimit || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="admin-empty">
                        No users have reached their daily AI limit today.
                      </td>
                    </tr>
                  ) : (
                    (a.usersHitAiLimit || []).map((p) => (
                      <tr key={p._id}>
                        <td>
                          <span className={`badge badge-${p._id}`}>{p._id}</span>
                        </td>
                        <td className="text-muted">
                          {p._id === "ultra" ? "750 / day" : p._id === "pro" ? "250 / day" : "50 / day"}
                        </td>
                        <td style={{ fontWeight: 700, color: "var(--admin-yellow)" }}>{p.hitLimit}</td>
                        <td className="text-muted">
                          {p._id === "free" && p.hitLimit > 0
                            ? "High conversion candidate to Pro"
                            : p.hitLimit > 0
                            ? "Heavy power-user cohort"
                            : "Healthy headroom"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Leaderboards */}
            <div className="grid-2">
              <LeaderboardTable
                title="Top 10 AI Users (Lifetime)"
                icon={Zap}
                users={a.topAiUsersLifetime || []}
                valueKey="aiDailyUsage"
                lifetimeKey
                onRowClick={(id) => navigate(`/admin/users/${id}`)}
              />
              <LeaderboardTable
                title="Top 10 Voca Users Today"
                icon={Mic}
                users={a.topVocaUsersToday || []}
                valueKey="vocaDailyUsage"
                onRowClick={(id) => navigate(`/admin/users/${id}`)}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
