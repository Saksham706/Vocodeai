import React, { useState } from "react";
import { LifeBuoy, MessageSquareHeart, Send, Star, Lock, CheckCircle2, AlertCircle } from "lucide-react";
import { BACKEND_URL } from "../../config/apiConfig";
import { authFetch } from "../../utils/api";

export default function FooterSupportFeedback({ accessToken, onRequireAuth }) {
  // Support state
  const [supSubject, setSupSubject] = useState("");
  const [supMessage, setSupMessage] = useState("");
  const [supState, setSupState] = useState({ loading: false, error: "", success: "", authPrompt: false });

  // Feedback state
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState("");
  const [fbState, setFbState] = useState({ loading: false, error: "", success: "", authPrompt: false });

  const handleSupportInput = (setter) => (e) => {
    const val = e.target.value;
    setter(val);
    if (!accessToken && val.trim().length > 0) {
      setSupState((s) => ({ ...s, authPrompt: true, error: "", success: "" }));
    } else if (!val.trim()) {
      setSupState((s) => ({ ...s, authPrompt: false }));
    }
  };

  const handleFeedbackInput = (e) => {
    const val = e.target.value;
    setFbMessage(val);
    if (!accessToken && val.trim().length > 0) {
      setFbState((s) => ({ ...s, authPrompt: true, error: "", success: "" }));
    } else if (!val.trim()) {
      setFbState((s) => ({ ...s, authPrompt: false }));
    }
  };

  const submitEntry = async (type) => {
    const isSupport = type === "support";
    const setState = isSupport ? setSupState : setFbState;
    const message = (isSupport ? supMessage : fbMessage).trim();

    if (!accessToken) {
      setState({ loading: false, error: "", success: "", authPrompt: true });
      return;
    }
    if (message.length < 3) {
      setState({ loading: false, error: "Please enter at least 3 characters.", success: "", authPrompt: false });
      return;
    }

    setState({ loading: true, error: "", success: "", authPrompt: false });
    try {
      const res = await authFetch(`${BACKEND_URL}/api/support`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          type,
          subject: isSupport ? supSubject.trim() : "",
          rating: !isSupport ? fbRating : undefined,
          message,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setState({ loading: false, error: "", success: "", authPrompt: true });
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit.");
      }

      if (isSupport) {
        setSupSubject("");
        setSupMessage("");
      } else {
        setFbMessage("");
      }
      setState({
        loading: false,
        error: "",
        success: data.message || (isSupport ? "Support request sent!" : "Thank you for your feedback!"),
        authPrompt: false,
      });
    } catch (err) {
      setState({ loading: false, error: err.message || "Something went wrong.", success: "", authPrompt: false });
    }
  };

  return (
    <div className="footer-support-feedback-grid">
      {/* Support Card */}
      <div className="footer-sf-card">
        <div className="footer-sf-header">
          <div className="footer-sf-icon is-support">
            <LifeBuoy size={14} />
          </div>
          <div className="footer-sf-title-group">
            <h3 className="footer-sf-title">Client Concierge</h3>
            <span className="footer-sf-kicker">Direct Support</span>
          </div>
          <span className="footer-sf-badge">24/7</span>
        </div>

        <input
          type="text"
          className="footer-sf-input"
          placeholder="Subject (optional)"
          value={supSubject}
          onChange={handleSupportInput(setSupSubject)}
          maxLength={140}
        />
        <textarea
          className="footer-sf-textarea"
          rows={1}
          placeholder="Describe your issue..."
          value={supMessage}
          onChange={handleSupportInput(setSupMessage)}
          maxLength={2000}
        />

        {supState.authPrompt && (
          <div className="footer-sf-notice is-warn">
            <Lock size={13} />
            <span>Please register first to send a support request.</span>
            <button type="button" className="footer-sf-auth-btn" onClick={onRequireAuth}>
              Register
            </button>
          </div>
        )}
        {supState.error && (
          <div className="footer-sf-notice is-error">
            <AlertCircle size={13} />
            <span>{supState.error}</span>
          </div>
        )}
        {supState.success && (
          <div className="footer-sf-notice is-success">
            <CheckCircle2 size={13} />
            <span>{supState.success}</span>
          </div>
        )}

        <button
          type="button"
          className="footer-sf-submit"
          disabled={supState.loading}
          onClick={() => submitEntry("support")}
        >
          <Send size={13} />
          <span>{supState.loading ? "Sending..." : "Send Support Request"}</span>
        </button>
      </div>

      {/* Your Feedback Card */}
      <div className="footer-sf-card">
        <div className="footer-sf-header">
          <div className="footer-sf-icon is-feedback">
            <MessageSquareHeart size={14} />
          </div>
          <div className="footer-sf-title-group">
            <h3 className="footer-sf-title">Atelier Feedback</h3>
            <span className="footer-sf-kicker">Rate Experience</span>
          </div>
          <div className="footer-sf-stars" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={`footer-sf-star-btn ${fbRating >= n ? "is-active" : ""}`}
                onClick={() => {
                  setFbRating(n);
                  if (!accessToken) {
                    setFbState((s) => ({ ...s, authPrompt: true }));
                  }
                }}
                aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
              >
                <Star size={12} fill={fbRating >= n ? "currentColor" : "none"} />
              </button>
            ))}
          </div>
        </div>

        <textarea
          className="footer-sf-textarea is-tall"
          rows={2}
          placeholder="Share your feedback or ideas..."
          value={fbMessage}
          onChange={handleFeedbackInput}
          maxLength={2000}
        />

        {fbState.authPrompt && (
          <div className="footer-sf-notice is-warn">
            <Lock size={13} />
            <span>Please register first to submit your feedback.</span>
            <button type="button" className="footer-sf-auth-btn" onClick={onRequireAuth}>
              Register
            </button>
          </div>
        )}
        {fbState.error && (
          <div className="footer-sf-notice is-error">
            <AlertCircle size={13} />
            <span>{fbState.error}</span>
          </div>
        )}
        {fbState.success && (
          <div className="footer-sf-notice is-success">
            <CheckCircle2 size={13} />
            <span>{fbState.success}</span>
          </div>
        )}

        <button
          type="button"
          className="footer-sf-submit"
          disabled={fbState.loading}
          onClick={() => submitEntry("feedback")}
        >
          <Send size={13} />
          <span>{fbState.loading ? "Submitting..." : "Submit Feedback"}</span>
        </button>
      </div>
    </div>
  );
}
