import React, { useEffect, useRef, useState } from "react";
import { KeyRound, X, ArrowRight, RotateCcw } from "lucide-react";

export default function JoinInviteModal({
  isOpen,
  onClose,
  onJoinSuccess,
  joinByCode,
}) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setCode("");
      setError("");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed || loading) return;

    setLoading(true);
    setError("");
    try {
      const res = await joinByCode(trimmed);
      onJoinSuccess?.(res);
    } catch (err) {
      setError(
        err?.response?.data?.error || "Invalid or expired invitation code."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="dash-modal-overlay"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div
        className="dash-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-invite-title"
      >
        <div className="dash-modal-header">
          <div className="dash-modal-title-wrap">
            <div className="dash-modal-icon">
              <KeyRound size={17} />
            </div>
            <h3 id="join-invite-title">Enter Invitation Code</h3>
          </div>
          <button
            className="dash-modal-close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="dash-modal-body">
            <p
              style={{
                fontSize: 12.5,
                color: "#94a3b8",
                margin: "0 0 12px 0",
                lineHeight: 1.45,
              }}
            >
              Paste the workspace invitation code shared by your teammate to join
              and collaborate in real time.
            </p>
            <label className="dash-modal-label" htmlFor="dash-invite-code-input">
              Invitation Code
            </label>
            <input
              id="dash-invite-code-input"
              ref={inputRef}
              type="text"
              className="dash-modal-input"
              placeholder="e.g. A8F2K9B4"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                if (error) setError("");
              }}
              disabled={loading}
              maxLength={32}
              autoComplete="off"
              style={{
                fontFamily: "monospace",
                letterSpacing: "0.14em",
                fontSize: 15,
                fontWeight: 600,
                textTransform: "uppercase",
              }}
            />
            {error && (
              <div
                style={{
                  marginTop: 10,
                  padding: "8px 10px",
                  borderRadius: 7,
                  fontSize: 12,
                  background: "rgba(239, 68, 68, 0.12)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                  color: "#fca5a5",
                }}
              >
                {error}
              </div>
            )}
          </div>

          <div className="dash-modal-footer">
            <button
              type="button"
              className="dash-modal-btn-cancel"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="dash-modal-btn-primary"
              disabled={loading || !code.trim()}
            >
              {loading ? (
                <>
                  <RotateCcw size={14} className="spin-icon" />
                  <span>Joining...</span>
                </>
              ) : (
                <>
                  <span>Join Workspace</span>
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
