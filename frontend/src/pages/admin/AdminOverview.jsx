import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users, FolderOpen, Zap, Mic, TrendingUp,
  UserCheck, UserX, Shield, Activity, Calendar, RotateCcw,
  MessageSquare, IndianRupee, RefreshCw, ArrowUpRight,
} from "lucide-react";
import adminApi from "../../services/adminApi";
import {
  TrendBarAreaChart,
  DonutChart,
  ChartInsight,
} from "../../components/admin/AdminCharts";

function StatCard({ label, value, sub, color = "#8b5a2b", icon: Icon }) {
  return (
    <div className="admin-stat-card">
      <div className="admin-stat-top">
        <div className="admin-stat-label">{label}</div>
        <div className="admin-stat-icon" style={{ background: `${color}18` }}>
          <Icon size={16} style={{ color }} />
        </div>
      </div>
      <div className="admin-stat-value">{value ?? "—"}</div>
      {sub && <div className="admin-stat-sub">{sub}</div>}
    </div>
  );
}

export default function AdminOverview() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("all"); // all | today | 7d | 30d | single | range
  const [chartDays, setChartDays] = useState(14);
  const [singleDate, setSingleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState(() => new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const fetchOverview = useCallback(() => {
    setLoading(true);
    const params = {};
    const today = new Date().toISOString().slice(0, 10);

    if (mode === "today") {
      params.date = today;
    } else if (mode === "7d") {
      params.startDate = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      params.endDate = today;
    } else if (mode === "30d") {
      params.startDate = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      params.endDate = today;
    } else if (mode === "single" && singleDate) {
      params.date = singleDate;
    } else if (mode === "range") {
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
    }

    adminApi
      .getOverview(params)
      .then((r) => setData(r.overview))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [mode, singleDate, startDate, endDate]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const o = data || {};
  const resetFilter = () => setMode("all");

  const planItems = [
    { label: "Free Plan", value: o.planBreakdown?.free || 0, color: "#8c7a6b" },
    { label: "Pro Plan", value: o.planBreakdown?.pro || 0, color: "#3b6e9c" },
    { label: "Ultra Plan", value: o.planBreakdown?.ultra || 0, color: "#7d4e8d" },
  ];

  const totalPlanUsers = planItems.reduce((s, i) => s + i.value, 0);
  const paidUsers = (o.planBreakdown?.pro || 0) + (o.planBreakdown?.ultra || 0);
  const paidRate = totalPlanUsers ? Math.round((paidUsers / totalPlanUsers) * 100) : 0;

  return (
    <>
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          Executive Overview
          <span className="admin-topbar-sub">Real-time platform metrics &amp; growth telemetry</span>
        </div>
        <span className="text-muted text-sm">
          {new Date().toLocaleDateString("en-IN", { dateStyle: "long" })}
        </span>
        <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={fetchOverview} disabled={loading}>
          <RefreshCw size={13} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <div className="admin-page">
        {/* Intro Banner */}
        <div className="admin-section-intro">
          <div>
            <div className="admin-section-intro-title">Platform Command Center</div>
            <div className="admin-section-intro-desc">
              Monitor user acquisition, workspace creation, AI &amp; Voca voice command volume, subscription mix, and server uptime from a single unified view.
            </div>
          </div>
          <div className="flex gap-2">
            <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => navigate("/admin/users")}>
              Manage Users <ArrowUpRight size={13} />
            </button>
            <button className="admin-btn admin-btn-primary admin-btn-sm" onClick={() => navigate("/admin/analytics")}>
              Deep Analytics <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="admin-card mb-4" style={{ padding: "12px 16px" }}>
          <div className="flex items-center gap-2" style={{ flexWrap: "wrap" }}>
            <span className="flex items-center gap-2 text-sm fw-600" style={{ marginRight: 6 }}>
              <Calendar size={14} style={{ color: "var(--admin-accent)" }} /> Time Window:
            </span>
            {[
              { id: "all", label: "All Time" },
              { id: "today", label: "Today" },
              { id: "7d", label: "Last 7 Days" },
              { id: "30d", label: "Last 30 Days" },
              { id: "single", label: "Specific Date" },
              { id: "range", label: "Date Range" },
            ].map((item) => (
              <button
                key={item.id}
                className={`admin-btn admin-btn-sm ${mode === item.id ? "admin-btn-primary" : "admin-btn-ghost"}`}
                onClick={() => setMode(item.id)}
              >
                {item.label}
              </button>
            ))}

            {mode === "single" && (
              <input
                type="date"
                className="admin-input"
                style={{ padding: "4px 10px", fontSize: 12 }}
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
              />
            )}

            {mode === "range" && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  className="admin-input"
                  style={{ padding: "4px 10px", fontSize: 12 }}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <span className="text-muted">to</span>
                <input
                  type="date"
                  className="admin-input"
                  style={{ padding: "4px 10px", fontSize: 12 }}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            )}

            {mode !== "all" && (
              <button className="admin-btn admin-btn-ghost admin-btn-sm ml-auto" onClick={resetFilter}>
                <RotateCcw size={12} /> Reset
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="admin-loading">
            <Activity size={18} className="spin" /> Loading platform overview…
          </div>
        ) : (
          <>
            {/* Top KPIs */}
            <div className="admin-stats-grid">
              <StatCard
                label={o.isFiltered ? "Users (Filtered)" : "Total Users"}
                value={o.totalUsers}
                sub={o.isFiltered ? "registered in selected period" : `+${o.newUsersToday ?? 0} signed up today`}
                color="#8b5a2b"
                icon={Users}
              />
              <StatCard
                label="New This Week"
                value={o.newUsersThisWeek}
                sub={`+${o.newUsersThisMonth ?? 0} in last 30 days`}
                color="#3b6e9c"
                icon={TrendingUp}
              />
              <StatCard
                label={o.isFiltered ? "Workspaces (Filtered)" : "Total Workspaces"}
                value={o.totalWorkspaces}
                sub={o.isFiltered ? "created in period" : "projects across all users"}
                color="#2e7d4f"
                icon={FolderOpen}
              />
              <StatCard
                label="Total AI Chats"
                value={o.totalChats ?? 0}
                sub="saved conversation threads"
                color="#7d4e8d"
                icon={MessageSquare}
              />
              <StatCard
                label="Verified Users"
                value={o.verifiedUsers}
                sub={`${o.totalUsers ? Math.round((o.verifiedUsers / o.totalUsers) * 100) : 0}% email confirmed`}
                color="#b7791f"
                icon={UserCheck}
              />
              <StatCard
                label="Suspended Users"
                value={o.suspendedUsers}
                sub="locked / restricted accounts"
                color="#c0392b"
                icon={UserX}
              />
              <StatCard
                label={mode === "single" ? `AI Chats (${singleDate})` : "AI Chats Today"}
                value={o.aiUsageToday}
                sub="daily prompt volume"
                color="#8b5a2b"
                icon={Zap}
              />
              <StatCard
                label={mode === "single" ? `Voca (${singleDate})` : "Voca Today"}
                value={o.vocaUsageToday}
                sub="voice commands executed"
                color="#c96428"
                icon={Mic}
              />
              <StatCard
                label="Estimated MRR"
                value={`₹${(o.mrrINR || 0).toLocaleString("en-IN")}`}
                sub={`$${(o.mrrUSD || 0).toLocaleString()} USD equivalent`}
                color="#2e7d4f"
                icon={IndianRupee}
              />
              <StatCard
                label="Server Uptime"
                value={`${Math.floor((o.serverUptime || 0) / 3600)}h ${Math.floor(((o.serverUptime || 0) % 3600) / 60)}m`}
                sub="continuous backend uptime"
                color="#2e7d4f"
                icon={Activity}
              />
            </div>

            {/* Charts Row */}
            <div className="grid-2">
              {/* Signups & Workspaces Dual-Trend Chart */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-title">
                      <TrendingUp size={15} /> User Signups &amp; Workspace Growth
                    </div>
                    <div className="admin-card-subtitle">
                      Daily acquisition cadence comparing new user registrations against newly created workspaces.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {[14, 30].map((d) => (
                      <button
                        key={d}
                        className={`admin-btn admin-btn-sm ${chartDays === d ? "admin-btn-primary" : "admin-btn-ghost"}`}
                        onClick={() => setChartDays(d)}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>

                <TrendBarAreaChart
                  data={o.signupTrend || []}
                  secondaryData={o.workspaceTrend || []}
                  days={chartDays}
                  color="#8b5a2b"
                  secondaryColor="#2e7d4f"
                  primaryLabel="User Signups"
                  secondaryLabel="Workspaces"
                />

                <ChartInsight title="Chart Guide">
                  Brown bars and the trend line track <strong>daily user signups</strong>, while sage-green bars show <strong>new workspaces</strong> created on the same day. Hover over any day to inspect exact counts.
                </ChartInsight>
              </div>

              {/* Plan Distribution Donut Chart */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-title">
                      <Shield size={15} /> Subscription Plan Distribution
                    </div>
                    <div className="admin-card-subtitle">
                      Share of registered accounts across Free, Pro, and Ultra subscription tiers.
                    </div>
                  </div>
                  <span className="badge badge-info">{paidRate}% Paid</span>
                </div>

                <DonutChart items={planItems} centerLabel="Users" />

                <ChartInsight title="Conversion Summary">
                  Out of <strong>{totalPlanUsers}</strong> total users, <strong>{paidUsers}</strong> ({paidRate}%) are on paid tiers (Pro or Ultra), generating an estimated <strong>₹{(o.mrrINR || 0).toLocaleString("en-IN")}/mo</strong> in recurring revenue.
                </ChartInsight>
              </div>
            </div>

            {/* Tables Row: Top AI Users + Recent Signups */}
            <div className="grid-2">
              <div className="admin-table-wrap">
                <div className="admin-table-header">
                  <div className="admin-table-title">
                    <Zap size={14} /> Top AI Users ({o.usageDateKey || "Today"})
                  </div>
                  <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => navigate("/admin/analytics")}>
                    Full Report
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>User</th>
                        <th>Plan</th>
                        <th>Today</th>
                        <th>Lifetime</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(o.topAiUsers || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="admin-empty">
                            No AI chat activity recorded for this date yet.
                          </td>
                        </tr>
                      ) : (
                        (o.topAiUsers || []).map((u, i) => (
                          <tr
                            key={u._id}
                            onClick={() => navigate(`/admin/users/${u._id}`)}
                            style={{ cursor: "pointer" }}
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
                              {u.aiDailyUsage?.count || 0}
                            </td>
                            <td className="text-muted">{u.aiDailyUsage?.lifetimeCount || 0}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="admin-table-wrap">
                <div className="admin-table-header">
                  <div className="admin-table-title">
                    <Users size={14} /> Recent Registrations
                  </div>
                  <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => navigate("/admin/users")}>
                    View All
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Plan</th>
                        <th>Status</th>
                        <th>Joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(o.recentUsers || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="admin-empty">
                            No recent signups in this period.
                          </td>
                        </tr>
                      ) : (
                        (o.recentUsers || []).map((u) => (
                          <tr
                            key={u._id}
                            onClick={() => navigate(`/admin/users/${u._id}`)}
                            style={{ cursor: "pointer" }}
                          >
                            <td>
                              <div style={{ fontWeight: 600 }}>
                                {u.firstName} {u.lastName}
                              </div>
                              <div className="text-muted">{u.email}</div>
                            </td>
                            <td>
                              <span className={`badge badge-${u.plan || "free"}`}>{u.plan || "free"}</span>
                            </td>
                            <td>
                              {u.isVerified ? (
                                <span className="badge badge-green">Verified</span>
                              ) : (
                                <span className="badge badge-yellow">Pending</span>
                              )}
                            </td>
                            <td className="text-muted">
                              {new Date(u.createdAt).toLocaleDateString("en-IN")}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
