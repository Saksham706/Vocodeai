import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  CreditCard, ChevronLeft, ChevronRight, RefreshCw,
  CalendarPlus, Download, IndianRupee, CheckCircle,
} from "lucide-react";
import adminApi from "../../services/adminApi";
import {
  DonutChart,
  HorizontalBreakdownChart,
  ChartInsight,
} from "../../components/admin/AdminCharts";
import { exportToCsv } from "../../utils/csvExport";

function ExtendModal({ sub, onClose, onSaved }) {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setLoading(true);
    try {
      await adminApi.extendPlan(sub._id, days);
      onSaved(`Extended ${sub.email} by ${days} days`);
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-title">Extend Plan for {sub.email}</div>
        <div className="admin-form-group">
          <label className="admin-form-label">Days to extend</label>
          <input
            type="number"
            min={1}
            max={365}
            className="admin-input w-full"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </div>
        <div className="text-muted" style={{ fontSize: 12, marginBottom: 8 }}>
          Current expiry: {sub.planExpiresAt ? new Date(sub.planExpiresAt).toLocaleDateString("en-IN") : "—"}
        </div>
        <div className="admin-modal-actions">
          <button className="admin-btn admin-btn-ghost" onClick={onClose}>Cancel</button>
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={loading}>
            {loading ? "Saving…" : "Extend Subscription"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminSubscriptions() {
  const navigate = useNavigate();
  const [data, setData] = useState({ subscriptions: [], total: 0, revenue: {} });
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [planFilter, setPlanFilter] = useState("");
  const [expiringSoon, setExpiringSoon] = useState(false);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");
  const LIMIT = 20;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSubscriptions({
        page,
        limit: LIMIT,
        plan: planFilter,
        expiringSoon: expiringSoon ? "true" : "",
      });
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, planFilter, expiringSoon]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const { subscriptions = [], total = 0, revenue = {} } = data;
  const totalPages = Math.ceil(total / LIMIT);

  const subscriberMix = [
    { label: "Pro Subscribers", value: revenue.proCount ?? 0, color: "#3b6e9c" },
    { label: "Ultra Subscribers", value: revenue.ultraCount ?? 0, color: "#7d4e8d" },
    { label: "Expired Plans", value: revenue.expiredCount ?? 0, color: "#c0392b" },
  ];

  const handleExport = () => {
    exportToCsv(
      `vocodeai-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { label: "Name", get: (s) => `${s.firstName || ""} ${s.lastName || ""}`.trim() },
        { label: "Email", get: (s) => s.email },
        { label: "Plan", get: (s) => s.plan },
        { label: "Provider", get: (s) => s.billingProvider || "" },
        { label: "Started", get: (s) => s.planStartedAt ? new Date(s.planStartedAt).toISOString() : "" },
        { label: "Expires", get: (s) => s.planExpiresAt ? new Date(s.planExpiresAt).toISOString() : "" },
        { label: "Razorpay Order", get: (s) => s.razorpayOrderId || "" },
      ],
      subscriptions
    );
    showToast("Exported subscriptions CSV");
  };

  return (
    <>
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          Subscriptions &amp; Revenue
          <span className="admin-topbar-sub">MRR tracking, renewals &amp; billing extensions</span>
        </div>
        <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={handleExport} disabled={!subscriptions.length}>
          <Download size={13} /> Export CSV
        </button>
      </div>

      <div className="admin-page">
        {/* Revenue KPIs */}
        <div className="admin-stats-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))" }}>
          {[
            { label: "MRR (INR)", value: `₹${(revenue.mrrINR || 0).toLocaleString("en-IN")}`, color: "#2e7d4f", sub: "monthly recurring revenue" },
            { label: "MRR (USD)", value: `$${(revenue.mrrUSD || 0).toLocaleString()}`, color: "#8b5a2b", sub: "international equivalent" },
            { label: "Pro Users", value: revenue.proCount ?? 0, color: "#3b6e9c", sub: "active Pro tier accounts" },
            { label: "Ultra Users", value: revenue.ultraCount ?? 0, color: "#7d4e8d", sub: "active Ultra tier accounts" },
            { label: "Expired Plans", value: revenue.expiredCount ?? 0, color: "#c0392b", sub: "require renewal or grace" },
          ].map((s) => (
            <div className="admin-stat-card" key={s.label}>
              <div className="admin-stat-label">{s.label}</div>
              <div className="admin-stat-value" style={{ color: s.color, fontSize: 24 }}>{s.value}</div>
              <div className="admin-stat-sub">{s.sub}</div>
            </div>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid-2">
          <div className="admin-card">
            <div className="admin-card-header">
              <div>
                <div className="admin-card-title">
                  <CreditCard size={15} /> Paid Tier &amp; Expiry Breakdown
                </div>
                <div className="admin-card-subtitle">
                  Comparison of active Pro, Ultra, and lapsed/expired paid subscriptions.
                </div>
              </div>
            </div>
            <DonutChart items={subscriberMix} centerLabel="Paid Accts" />
            <ChartInsight title="Retention Watch">
              Keep an eye on <strong>Expired Plans</strong> ({revenue.expiredCount ?? 0}). Use the &ldquo;Expiring in 7 days&rdquo; filter below to proactively extend or notify customers before churn.
            </ChartInsight>
          </div>

          <div className="admin-card">
            <div className="admin-card-header">
              <div>
                <div className="admin-card-title">
                  <IndianRupee size={15} /> Subscriber Volume by Tier
                </div>
                <div className="admin-card-subtitle">
                  Relative headcount of Pro vs Ultra accounts contributing to Monthly Recurring Revenue.
                </div>
              </div>
            </div>
            <HorizontalBreakdownChart
              items={[
                { label: "Pro Tier", value: revenue.proCount ?? 0, color: "#3b6e9c" },
                { label: "Ultra Tier", value: revenue.ultraCount ?? 0, color: "#7d4e8d" },
              ]}
              emptyText="No paid subscribers yet."
            />
            <ChartInsight title="Revenue Note">
              Current MRR stands at <strong>₹{(revenue.mrrINR || 0).toLocaleString("en-IN")}</strong> (<strong>${(revenue.mrrUSD || 0).toLocaleString()}</strong>). Extending a user&apos;s plan manually sets or shifts their <code>planExpiresAt</code> date.
            </ChartInsight>
          </div>
        </div>

        {/* Table */}
        <div className="admin-table-wrap">
          <div className="admin-table-header">
            <div className="admin-table-title">
              <CreditCard size={14} /> Paid Subscribers ({total})
            </div>
            <select
              className="admin-select"
              value={planFilter}
              onChange={(e) => {
                setPlanFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Paid</option>
              <option value="pro">Pro</option>
              <option value="ultra">Ultra</option>
            </select>
            <label className="flex items-center gap-2 text-sm" style={{ cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={expiringSoon}
                onChange={(e) => {
                  setExpiringSoon(e.target.checked);
                  setPage(1);
                }}
              />
              Expiring in 7 days
            </label>
            <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={fetchData}>
              <RefreshCw size={13} className={loading ? "spin" : ""} />
            </button>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="admin-loading">Loading subscriptions…</div>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Provider</th>
                    <th>Started</th>
                    <th>Expires</th>
                    <th>Razorpay Order</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="admin-empty">
                        No paid subscriptions match the current filter.
                      </td>
                    </tr>
                  ) : (
                    subscriptions.map((s) => {
                      const isExpired = s.planExpiresAt && new Date(s.planExpiresAt) < new Date();
                      return (
                        <tr key={s._id}>
                          <td onClick={() => navigate(`/admin/users/${s._id}`)} style={{ cursor: "pointer" }}>
                            <div style={{ fontWeight: 600 }}>
                              {s.firstName} {s.lastName}
                            </div>
                            <div className="text-muted">{s.email}</div>
                          </td>
                          <td>
                            <span className={`badge badge-${s.plan}`}>{s.plan}</span>
                          </td>
                          <td className="text-muted">{s.billingProvider || "—"}</td>
                          <td className="text-muted">
                            {s.planStartedAt ? new Date(s.planStartedAt).toLocaleDateString("en-IN") : "—"}
                          </td>
                          <td>
                            <span className={isExpired ? "badge badge-red" : "badge badge-green"}>
                              {s.planExpiresAt ? new Date(s.planExpiresAt).toLocaleDateString("en-IN") : "—"}
                            </span>
                          </td>
                          <td className="text-muted" style={{ fontFamily: "monospace", fontSize: 11 }}>
                            {s.razorpayOrderId?.slice(-10) || "—"}
                          </td>
                          <td>
                            <button
                              className="admin-btn admin-btn-ghost admin-btn-sm"
                              onClick={() => setModal(s)}
                              title="Extend plan"
                            >
                              <CalendarPlus size={12} /> Extend
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>

          {totalPages > 1 && (
            <div className="admin-pagination">
              <span className="text-muted">Page {page} of {totalPages}</span>
              <div className="admin-pagination-pages">
                <button className="admin-page-btn" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft size={12} />
                </button>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    className={`admin-page-btn ${p === page ? "active" : ""}`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button className="admin-page-btn" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
                  <ChevronRight size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {modal && (
        <ExtendModal
          sub={modal}
          onClose={() => setModal(null)}
          onSaved={(msg) => {
            fetchData();
            showToast(msg);
          }}
        />
      )}

      {toast && (
        <div className="admin-toast">
          <CheckCircle size={15} style={{ color: "#86efac" }} /> {toast}
        </div>
      )}
    </>
  );
}
