import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FolderOpen, Trash2, Search, ChevronLeft, ChevronRight,
  RefreshCw, Download, CheckCircle,
} from "lucide-react";
import adminApi from "../../services/adminApi";
import { exportToCsv } from "../../utils/csvExport";

export default function AdminWorkspaces() {
  const navigate = useNavigate();
  const [workspaces, setWorkspaces] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");
  const LIMIT = 20;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getWorkspaces({ page, limit: LIMIT, search });
      setWorkspaces(res.workspaces || []);
      setTotal(res.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete workspace "${name}"? This cannot be undone.`)) return;
    try {
      await adminApi.deleteWorkspace(id);
      showToast(`Deleted workspace "${name}"`);
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `vocodeai-workspaces-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { label: "Name", get: (w) => w.name },
        { label: "Type", get: (w) => w.type || "general" },
        { label: "Owner Email", get: (w) => w.owner?.email || "" },
        { label: "Owner Plan", get: (w) => w.owner?.plan || "" },
        { label: "Pinned", get: (w) => (w.isPinned ? "Yes" : "No") },
        { label: "Last Synced", get: (w) => w.lastSyncedToR2 ? new Date(w.lastSyncedToR2).toISOString() : "Never" },
        { label: "Created", get: (w) => new Date(w.createdAt).toISOString() },
      ],
      workspaces
    );
    showToast("Exported workspaces CSV");
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <>
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          Workspace Explorer
          <span className="admin-topbar-sub">Inspect user projects, R2 cloud sync status &amp; ownership</span>
        </div>
        <span className="badge badge-info">{total} total</span>
        <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={handleExport} disabled={!workspaces.length}>
          <Download size={13} /> Export CSV
        </button>
      </div>

      <div className="admin-page">
        <div className="admin-table-wrap">
          <div className="admin-table-header">
            <div className="flex items-center gap-2" style={{ flex: 1 }}>
              <Search size={14} style={{ color: "var(--admin-muted)" }} />
              <input
                className="admin-input"
                style={{ flex: 1, maxWidth: 320 }}
                placeholder="Search by workspace name…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={fetchData}>
              <RefreshCw size={13} className={loading ? "spin" : ""} /> Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="admin-loading">
                <FolderOpen size={16} /> Loading workspaces…
              </div>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Owner</th>
                    <th>Owner Plan</th>
                    <th>Pinned</th>
                    <th>R2 Prefix</th>
                    <th>Last Synced</th>
                    <th>Created</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {workspaces.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="admin-empty">
                        No workspaces found
                      </td>
                    </tr>
                  ) : (
                    workspaces.map((w) => (
                      <tr key={w._id}>
                        <td style={{ fontWeight: 600 }}>{w.name}</td>
                        <td>
                          <span className="badge badge-free">{w.type || "general"}</span>
                        </td>
                        <td>
                          {w.owner ? (
                            <div
                              onClick={() => navigate(`/admin/users/${w.owner._id}`)}
                              style={{ cursor: "pointer" }}
                            >
                              <div style={{ fontWeight: 600 }}>
                                {w.owner.firstName} {w.owner.lastName}
                              </div>
                              <div className="text-muted">{w.owner.email}</div>
                            </div>
                          ) : (
                            <span className="badge badge-red">No Owner</span>
                          )}
                        </td>
                        <td>
                          {w.owner ? (
                            <span className={`badge badge-${w.owner.plan}`}>{w.owner.plan}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>{w.isPinned ? <span className="badge badge-green">Yes</span> : "—"}</td>
                        <td className="text-muted" style={{ fontFamily: "monospace", fontSize: 11 }}>
                          {w.r2Prefix ? w.r2Prefix.slice(0, 24) + "…" : "—"}
                        </td>
                        <td>
                          {w.lastSyncedToR2 ? (
                            <span className="badge badge-green">
                              {new Date(w.lastSyncedToR2).toLocaleDateString("en-IN")}
                            </span>
                          ) : (
                            <span className="text-muted">Never</span>
                          )}
                        </td>
                        <td className="text-muted">
                          {new Date(w.createdAt).toLocaleDateString("en-IN")}
                        </td>
                        <td>
                          <button
                            className="admin-btn admin-btn-danger admin-btn-sm"
                            onClick={() => handleDelete(w._id, w.name)}
                            title="Delete workspace"
                          >
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>

          {totalPages > 1 && (
            <div className="admin-pagination">
              <span className="text-muted">
                Page {page} of {totalPages} &bull; {total} workspaces
              </span>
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

      {toast && (
        <div className="admin-toast">
          <CheckCircle size={15} style={{ color: "#86efac" }} /> {toast}
        </div>
      )}
    </>
  );
}
