import { useState, useEffect, useCallback } from "react";
import {
  LifeBuoy,
  MessageSquareHeart,
  Search,
  Trash2,
  Star,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Eye,
  Inbox,
} from "lucide-react";
import adminApi from "../../services/adminApi";

function fmtDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }) {
  if (status === "resolved") {
    return <span className="badge badge-green"><CheckCircle2 size={11} /> Resolved</span>;
  }
  if (status === "in_progress") {
    return <span className="badge badge-yellow"><Clock size={11} /> In Progress</span>;
  }
  return <span className="badge badge-red"><AlertCircle size={11} /> Open</span>;
}

function DetailModal({ item, onClose, onSaved }) {
  const [status, setStatus] = useState(item.status || "open");
  const [adminNote, setAdminNote] = useState(item.adminNote || "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.updateSupportFeedback(item._id, { status, adminNote });
      onSaved();
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal" style={{ width: 540 }} onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {item.type === "support" ? <LifeBuoy size={18} /> : <MessageSquareHeart size={18} />}
          <span>{item.type === "support" ? "Support Request" : "User Feedback"}</span>
        </div>

        <div style={{ marginBottom: 14, fontSize: 13, color: "var(--admin-text-sec)" }}>
          <div><strong>From:</strong> {item.userName} ({item.userEmail})</div>
          <div style={{ marginTop: 4 }}>
            <strong>Plan:</strong>{" "}
            <span className={`badge badge-${item.userPlan || "free"}`}>{item.userPlan || "free"}</span>
            {" • "}
            <strong>Submitted:</strong> {fmtDate(item.createdAt)}
          </div>
          {item.rating ? (
            <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 4 }}>
              <strong>Rating:</strong>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={13}
                  fill={i < item.rating ? "#fbbf24" : "none"}
                  color={i < item.rating ? "#fbbf24" : "#64748b"}
                />
              ))}
            </div>
          ) : null}
        </div>

        {item.subject ? (
          <div className="admin-form-group">
            <label className="admin-form-label">Subject</label>
            <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--admin-surface2)", border: "1px solid var(--admin-border)", fontSize: 13 }}>
              {item.subject}
            </div>
          </div>
        ) : null}

        <div className="admin-form-group">
          <label className="admin-form-label">Message</label>
          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--admin-surface2)", border: "1px solid var(--admin-border)", fontSize: 13, whiteSpace: "pre-wrap", maxHeight: 180, overflowY: "auto" }}>
            {item.message}
          </div>
        </div>

        <div className="admin-form-group">
          <label className="admin-form-label">Status</label>
          <select className="admin-select w-full" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>

        <div className="admin-form-group">
          <label className="admin-form-label">Admin Note (internal)</label>
          <textarea
            className="admin-input w-full"
            rows={3}
            style={{ resize: "vertical" }}
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder="Add resolution notes or follow-up details…"
          />
        </div>

        <div className="admin-modal-actions">
          <button className="admin-btn admin-btn-ghost" onClick={onClose}>Cancel</button>
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminSupport() {
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ open: 0, support: 0, feedback: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getSupportFeedback({
        type: typeFilter,
        status: statusFilter,
        search,
        page,
        limit: 20,
      });
      setItems(data.items || []);
      setCounts(data.counts || { open: 0, support: 0, feedback: 0 });
      setTotal(data.total || 0);
      setPages(data.pages || 1);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await adminApi.updateSupportFeedback(id, { status: nextStatus });
      load();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this support/feedback entry?")) return;
    try {
      await adminApi.deleteSupportFeedback(id);
      load();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <>
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          Support &amp; Feedback
          <span className="admin-topbar-sub">
            Registered user support tickets and product feedback from the footer concierge
          </span>
        </div>
        <button
          className="admin-btn admin-btn-ghost admin-btn-sm"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw size={13} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <div className="admin-page">
        <div className="admin-stats-grid">
          <div className="admin-stat-card">
            <div className="admin-stat-top">
              <div className="admin-stat-label">Open Items</div>
              <div className="admin-stat-icon" style={{ background: "rgba(192, 57, 43, 0.12)" }}>
                <AlertCircle size={16} style={{ color: "var(--admin-red)" }} />
              </div>
            </div>
            <div className="admin-stat-value" style={{ color: "var(--admin-red)" }}>
              {counts.open}
            </div>
            <div className="admin-stat-sub">Awaiting triage or resolution</div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-top">
              <div className="admin-stat-label">Support Tickets</div>
              <div className="admin-stat-icon" style={{ background: "rgba(59, 110, 156, 0.12)" }}>
                <LifeBuoy size={16} style={{ color: "var(--admin-blue)" }} />
              </div>
            </div>
            <div className="admin-stat-value" style={{ color: "var(--admin-blue)" }}>
              {counts.support}
            </div>
            <div className="admin-stat-sub">Direct client concierge requests</div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-top">
              <div className="admin-stat-label">Feedback Entries</div>
              <div className="admin-stat-icon" style={{ background: "rgba(46, 125, 79, 0.12)" }}>
                <MessageSquareHeart size={16} style={{ color: "var(--admin-green)" }} />
              </div>
            </div>
            <div className="admin-stat-value" style={{ color: "var(--admin-green)" }}>
              {counts.feedback}
            </div>
            <div className="admin-stat-sub">User ratings &amp; product ideas</div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-top">
              <div className="admin-stat-label">Filtered Total</div>
              <div className="admin-stat-icon" style={{ background: "rgba(139, 90, 43, 0.12)" }}>
                <Inbox size={16} style={{ color: "var(--admin-accent)" }} />
              </div>
            </div>
            <div className="admin-stat-value">{total}</div>
            <div className="admin-stat-sub">Matching current view</div>
          </div>
        </div>

        <div className="admin-table-card">
          <div className="admin-table-header">
            <div className="admin-table-title">
              <LifeBuoy size={16} style={{ color: "var(--admin-accent)" }} />
              <span>Submissions</span>
              <span className="badge badge-free" style={{ marginLeft: 4 }}>{total}</span>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ position: "relative" }}>
                <Search
                  size={14}
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--admin-muted)",
                  }}
                />
                <input
                  className="admin-input"
                  style={{ paddingLeft: 30, width: 220 }}
                  placeholder="Search user, subject, message…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <select
                className="admin-select"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Types</option>
                <option value="support">Support</option>
                <option value="feedback">Feedback</option>
              </select>
              <select
                className="admin-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="admin-loading" style={{ padding: 36 }}>Loading submissions…</div>
          ) : items.length === 0 ? (
            <div style={{ padding: 48, textAlign: "center", color: "var(--admin-muted)" }}>
              No support or feedback entries found.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>User</th>
                    <th>Subject &amp; Message</th>
                    <th>Rating</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item._id} style={{ cursor: "pointer" }} onClick={() => setSelected(item)}>
                      <td>
                        {item.type === "support" ? (
                          <span className="badge badge-pro"><LifeBuoy size={11} /> Support</span>
                        ) : (
                          <span className="badge badge-green"><MessageSquareHeart size={11} /> Feedback</span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.userName || "User"}</div>
                        <div style={{ fontSize: 12, color: "var(--admin-muted)" }}>{item.userEmail}</div>
                        <span className={`badge badge-${item.userPlan || "free"}`} style={{ marginTop: 4 }}>
                          {item.userPlan || "free"}
                        </span>
                      </td>
                      <td style={{ maxWidth: 340 }}>
                        {item.subject ? <div style={{ fontWeight: 600, marginBottom: 2 }}>{item.subject}</div> : null}
                        <div style={{ color: "var(--admin-text-sec)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.message}
                        </div>
                      </td>
                      <td>
                        {item.rating ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#d97706", fontWeight: 700 }}>
                            <Star size={13} fill="#fbbf24" color="#d97706" /> {item.rating}/5
                          </span>
                        ) : "—"}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <StatusBadge status={item.status} />
                          <select
                            className="admin-select"
                            style={{ padding: "3px 6px", fontSize: 11 }}
                            value={item.status}
                            onChange={(e) => handleStatusChange(item._id, e.target.value)}
                          >
                            <option value="open">Open</option>
                            <option value="in_progress">In Progress</option>
                            <option value="resolved">Resolved</option>
                          </select>
                        </div>
                      </td>
                      <td style={{ fontSize: 12, color: "var(--admin-muted)", whiteSpace: "nowrap" }}>
                        {fmtDate(item.createdAt)}
                      </td>
                      <td onClick={(e) => e.stopPropagation()} style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            className="admin-btn admin-btn-ghost admin-btn-sm"
                            onClick={() => setSelected(item)}
                            title="Inspect details"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            className="admin-btn admin-btn-danger admin-btn-sm"
                            onClick={() => handleDelete(item._id)}
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pages > 1 && (
            <div className="admin-pagination">
              <span>Page {page} of {pages}</span>
              <div className="admin-pagination-pages">
                <button className="admin-btn admin-btn-ghost admin-btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Prev
                </button>
                <button className="admin-btn admin-btn-ghost admin-btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selected && (
        <DetailModal item={selected} onClose={() => setSelected(null)} onSaved={load} />
      )}
    </>
  );
}
