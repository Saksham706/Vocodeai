import express from "express";
import { auth } from "../middleware/auth.js";
import User from "../models/User.js";
import SupportFeedback from "../models/SupportFeedback.js";
import { sendEmail } from "../utils/sendEmail.js";

const SUPPORT_INBOX = "vocodeai@gmail.com";

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const router = express.Router();

/**
 * POST /api/support
 * Registered users only: submit a Support ticket or Feedback from the footer.
 */
router.post("/", auth, async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");
    if (!userId) {
      return res.status(401).json({ error: "Please register first to submit support or feedback." });
    }

    const user = await User.findById(userId)
      .select("firstName lastName email plan isSuspended")
      .lean();

    if (!user) {
      return res.status(401).json({ error: "Account not found. Please register first." });
    }
    if (user.isSuspended) {
      return res.status(403).json({ error: "Your account is suspended." });
    }

    const type = String(req.body?.type || "").toLowerCase();
    if (type !== "support" && type !== "feedback") {
      return res.status(400).json({ error: "Type must be 'support' or 'feedback'." });
    }

    const message = String(req.body?.message || "").trim();
    if (!message || message.length < 3) {
      return res.status(400).json({ error: "Please enter a message (at least 3 characters)." });
    }

    const subject = String(req.body?.subject || "").trim().slice(0, 140);
    const rawRating = req.body?.rating;
    const rating =
      type === "feedback" && rawRating != null && Number(rawRating) >= 1 && Number(rawRating) <= 5
        ? Math.round(Number(rawRating))
        : null;

    const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Developer";

    const doc = await SupportFeedback.create({
      userId,
      userName: fullName,
      userEmail: user.email,
      userPlan: user.plan || "free",
      type,
      subject,
      rating,
      message: message.slice(0, 2000),
    });

    // Notify VocodeAI inbox in the background (never expose inbox email to client)
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      const emailSubject =
        type === "support"
          ? `[VocodeAI Support] ${subject || "New Support Request"} — ${user.email}`
          : `[VocodeAI Feedback] ${rating ? `${rating}/5 ★ ` : ""}from ${user.email}`;

      const html = `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;padding:16px;background:#0b1411;color:#e2e8f0;border-radius:10px;border:1px solid #1e3a2f;">
          <h2 style="margin:0 0 12px;color:#43e65c;">${type === "support" ? "New Support Request" : "New User Feedback"}</h2>
          <p style="margin:4px 0;"><strong>User:</strong> ${escapeHtml(fullName)} (${escapeHtml(user.email)})</p>
          <p style="margin:4px 0;"><strong>Plan:</strong> ${escapeHtml((user.plan || "free").toUpperCase())}</p>
          ${subject ? `<p style="margin:4px 0;"><strong>Subject:</strong> ${escapeHtml(subject)}</p>` : ""}
          ${rating ? `<p style="margin:4px 0;"><strong>Rating:</strong> ${rating} / 5</p>` : ""}
          <div style="margin-top:12px;padding:12px;background:#020b08;border-radius:8px;white-space:pre-wrap;">${escapeHtml(doc.message)}</div>
        </div>
      `;

      sendEmail(SUPPORT_INBOX, emailSubject, html, doc.message).catch((mailErr) => {
        console.error("SUPPORT/FEEDBACK EMAIL ERROR:", mailErr.message);
      });
    }

    return res.status(201).json({
      success: true,
      message:
        type === "support"
          ? "Support request submitted. Our team will review it shortly."
          : "Thank you for your feedback!",
      item: doc,
    });
  } catch (err) {
    console.error("SUPPORT/FEEDBACK SUBMIT ERROR:", err.message);
    return res.status(500).json({ error: "Failed to submit. Please try again." });
  }
});

export default router;
