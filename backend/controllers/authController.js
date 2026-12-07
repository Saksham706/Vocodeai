import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import axios from "axios";
import User from "../models/User.js";
import PendingSignup from "../models/PendingSignup.js";
import Workspace from "../models/Workspace.js";
import { getWorkspacesRoot } from "../config/paths.js";
import {
  generateAccessToken,
  generateRefreshToken,
  getRefreshCookieOptions,
  addRefreshTokenToUser,
  hasValidRefreshToken,
  removeRefreshTokenFromUser,
  shouldRotateRefreshToken,
} from "../utils/token.js";
import { generateOTP, hashOTP } from "../utils/otp.js";
import { sendEmail } from "../utils/sendEmail.js";
import {
  buildPasswordResetEmailHtml,
  buildSignupOtpEmailHtml,
} from "../utils/emailTemplates.js";
import { updateGitCredentialsForUser } from "../sandbox/containerManager.js";
import { getPlanConfig, getEffectivePlanId } from "../config/plans.js";

function getEmailLogoAttachment() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const localLogoPath = path.resolve(__dirname, "../assets/vcode.png");
  const hasLocalLogo = fs.existsSync(localLogoPath);
  const logoUrl = hasLocalLogo
    ? "cid:vocodeai-logo"
    : "https://vocodeai.com/vcode.png";
  const attachments = hasLocalLogo
    ? [
        {
          filename: "vcode.png",
          path: localLogoPath,
          cid: "vocodeai-logo",
          contentDisposition: "inline",
        },
      ]
    : [];
  return { logoUrl, attachments };
}

export async function signup(req, res) {
  try {
    const { firstName, lastName, phone, email, password } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!firstName?.trim() || !lastName?.trim() || !normalizedEmail || !password) {
      return res
        .status(400)
        .json({ error: "All required fields must be filled" });
    }

    if (String(password).length < 8) {
      return res
        .status(400)
        .json({ error: "Password must be at least 8 characters long" });
    }

    const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const exists = await User.findOne({
      email: { $regex: new RegExp(`^${escapedEmail}$`, "i") },
    });
    if (exists) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const otp = generateOTP();
    const otpHash = hashOTP(otp);
    const passwordHash = await bcrypt.hash(password, 12);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await PendingSignup.findOneAndUpdate(
      { email: normalizedEmail },
      {
        email: normalizedEmail,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: String(phone || "").trim(),
        passwordHash,
        otpHash,
        expiresAt,
      },
      { upsert: true, new: true }
    );

    const { logoUrl, attachments } = getEmailLogoAttachment();
    const html = buildSignupOtpEmailHtml({
      firstName: firstName.trim(),
      otp,
      logoUrl,
    });
    const text = `Hi ${firstName.trim()},\n\nYour Vocodeai email verification code is: ${otp}\n\nThis code expires in 10 minutes. Enter it to finish creating your account.\n\n- Vocodeai Security`;

    try {
      await sendEmail(
        normalizedEmail,
        "Vocodeai — Verify Your Email Address",
        html,
        text,
        attachments
      );
    } catch (mailErr) {
      console.error("Signup OTP email failed:", mailErr.message);
      return res.status(500).json({
        error: "Failed to send verification OTP email. Check SMTP settings.",
      });
    }

    res.json({
      requiresOtp: true,
      email: normalizedEmail,
      message: "Verification OTP sent to your email",
    });
  } catch (err) {
    res.status(500).json({ error: "Signup failed: " + err.message });
  }
}

export async function verifySignupOtp(req, res) {
  try {
    const { email, otp } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const cleanOtp = String(otp || "").trim();

    if (!normalizedEmail || !cleanOtp) {
      return res.status(400).json({ error: "Email and OTP are required" });
    }

    const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const exists = await User.findOne({
      email: { $regex: new RegExp(`^${escapedEmail}$`, "i") },
    });
    if (exists) {
      await PendingSignup.deleteOne({ email: normalizedEmail });
      return res.status(409).json({ error: "Email already registered" });
    }

    const pending = await PendingSignup.findOne({ email: normalizedEmail });
    if (!pending) {
      return res.status(400).json({
        error: "No pending signup found. Please submit your details again.",
      });
    }

    if (pending.expiresAt.getTime() < Date.now()) {
      await PendingSignup.deleteOne({ _id: pending._id });
      return res.status(400).json({
        error: "Verification OTP expired. Please request a new code.",
      });
    }

    if (hashOTP(cleanOtp) !== pending.otpHash) {
      return res.status(400).json({ error: "Invalid verification OTP" });
    }

    await User.create({
      firstName: pending.firstName,
      lastName: pending.lastName,
      phone: pending.phone,
      email: pending.email,
      passwordHash: pending.passwordHash,
      isVerified: true,
    });

    await PendingSignup.deleteOne({ _id: pending._id });

    res.json({ message: "Email verified and account created successfully" });
  } catch (err) {
    res.status(500).json({ error: "Verification failed: " + err.message });
  }
}

export async function resendSignupOtp(req, res) {
  try {
    const { email } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ error: "Email is required" });
    }

    const pending = await PendingSignup.findOne({ email: normalizedEmail });
    if (!pending) {
      return res.status(400).json({
        error: "No pending signup found. Please fill out the signup form again.",
      });
    }

    const otp = generateOTP();
    pending.otpHash = hashOTP(otp);
    pending.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await pending.save();

    const { logoUrl, attachments } = getEmailLogoAttachment();
    const html = buildSignupOtpEmailHtml({
      firstName: pending.firstName,
      otp,
      logoUrl,
    });
    const text = `Hi ${pending.firstName},\n\nYour new Vocodeai email verification code is: ${otp}\n\nThis code expires in 10 minutes.\n\n- Vocodeai Security`;

    try {
      await sendEmail(
        normalizedEmail,
        "Vocodeai — Verify Your Email Address",
        html,
        text,
        attachments
      );
    } catch (mailErr) {
      console.error("Resend signup OTP email failed:", mailErr.message);
      return res.status(500).json({
        error: "Failed to resend verification OTP email. Check SMTP settings.",
      });
    }

    res.json({ message: "A new verification OTP has been sent to your email" });
  } catch (err) {
    res.status(500).json({ error: "Resend failed: " + err.message });
  }
}

/* ================= LOGIN ================= */

export async function login(req, res) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || "").trim();
    if (!normalizedEmail || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await User.findOne({
      email: { $regex: new RegExp(`^${escapedEmail}$`, "i") },
    });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    if (user.isSuspended) {
      return res.status(403).json({
        error: "Your account has been suspended. Please contact support.",
      });
    }

    if (!user.passwordHash) {
      return res.status(401).json({
        error:
          "This account uses Google/GitHub sign-in and has no password set. Please continue with Google or use Forgot Password.",
      });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    addRefreshTokenToUser(user, refreshToken);
    await user.save();

    res.cookie("refreshToken", refreshToken, getRefreshCookieOptions());

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatar: user.avatar || "default",
        phone: user.phone || "",
        plan: getEffectivePlanId(user),
        isAdmin: Boolean(user.isAdmin),
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Login failed: " + err.message });
  }
}

/* ================= FORGOT PASSWORD ================= */

export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: "Email required" });

    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ message: "If email exists, OTP sent" });
    }

    const otp = generateOTP();
    const hash = await hashOTP(otp);

    user.resetOTP = hash;
    user.resetOTPExpiry = Date.now() + 10 * 60 * 1000;
    await user.save();

    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const localLogoPath = path.resolve(__dirname, "../assets/vcode.png");
    const hasLocalLogo = fs.existsSync(localLogoPath);
    const logoUrl = hasLocalLogo ? "cid:vocodeai-logo" : "https://vocodeai.com/vcode.png";
    const attachments = hasLocalLogo
      ? [
          {
            filename: "vcode.png",
            path: localLogoPath,
            cid: "vocodeai-logo",
            contentDisposition: "inline",
          },
        ]
      : [];

    const html = buildPasswordResetEmailHtml({
      firstName: user.firstName,
      otp,
      logoUrl,
    });
    const text = `Hi ${user.firstName || "Developer"},\n\nYour Vocodeai password reset verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.\n\n- Vocodeai Security`;

    try {
      await sendEmail(
        email,
        "Vocodeai — Password Reset Verification Code",
        html,
        text,
        attachments
      );
    } catch (mailErr) {
      console.error("Nodemailer failed:", mailErr.message);
      return res.status(500).json({
        error: "Failed to send email. Check SMTP settings.",
      });
    }

    res.json({ message: "OTP sent to email" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/* ================= RESET PASSWORD ================= */

export async function resetPassword(req, res) {
  try {
    const { email, otp, newPassword } = req.body;

    const user = await User.findOne({ email });
    if (!user || !user.resetOTP) {
      return res.status(400).json({ error: "Invalid request" });
    }

    if (user.resetOTPExpiry < Date.now()) {
      return res.status(400).json({ error: "OTP expired" });
    }

    const match = hashOTP(String(otp || "").trim()) === user.resetOTP;
    if (!match) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.resetOTP = undefined;
    user.resetOTPExpiry = undefined;
    await user.save();

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/* ================= REFRESH TOKEN ================= */

export async function refreshToken(req, res) {
  try {
    const incomingRefreshToken =
      req.cookies?.refreshToken || req.body?.refreshToken;

    if (!incomingRefreshToken) {
      return res.status(401).json({ error: "No refresh token provided" });
    }

    const decoded = jwt.verify(
      incomingRefreshToken,
      process.env.JWT_REFRESH_SECRET
    );

    const user = await User.findById(decoded.id);

    if (!user || !hasValidRefreshToken(user, incomingRefreshToken)) {
      return res.status(403).json({ error: "Invalid or reuse detected" });
    }

    const newAccessToken = generateAccessToken(user);
    let activeRefreshToken = incomingRefreshToken;

    if (shouldRotateRefreshToken(decoded)) {
      activeRefreshToken = generateRefreshToken(user);
      removeRefreshTokenFromUser(user, incomingRefreshToken);
      addRefreshTokenToUser(user, activeRefreshToken);
      await user.save();
    }

    res.cookie("refreshToken", activeRefreshToken, getRefreshCookieOptions());

    res.json({
      accessToken: newAccessToken,
      refreshToken: activeRefreshToken,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatar: user.avatar || "default",
        phone: user.phone || "",
        plan: getEffectivePlanId(user),
        isAdmin: Boolean(user.isAdmin),
      },
    });
  } catch (err) {
    console.error("Refresh token error:", err.message);
    res.status(403).json({ error: "Token expired or invalid: " + err.message });
  }
}

/* ================= LOGOUT ================= */

export async function logout(req, res) {
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  };

  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
        if (decoded?.id) {
          const user = await User.findById(decoded.id);
          if (user) {
            removeRefreshTokenFromUser(user, token);
            await user.save();
          }
        }
      } catch (err) {
        console.warn("Logout token verification warning:", err.message);
      }
    }

    res.clearCookie("refreshToken", cookieOptions);
    return res.json({ message: "Logged out successfully" });
  } catch (err) {
    res.clearCookie("refreshToken", cookieOptions);
    return res.json({ message: "Logged out" });
  }
}

/* ================= GITHUB OAUTH & INTEGRATION ================= */

/**
 * Initiates GitHub OAuth authorization (VS Code Style)
 */
export async function githubAuth(req, res) {
  try {
    const { token, workspaceId } = req.query;
    const origin = req.query.origin || process.env.FRONTEND_URL || "http://localhost:5173";

    if (!process.env.GITHUB_CLIENT_ID) {
      return res.redirect(
        `${origin}/workspace/${workspaceId || ""}?github_error=missing_client_id`
      );
    }

    let userId = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        userId = decoded.id;
      } catch (err) {
        console.warn("Invalid JWT in githubAuth query:", err.message);
      }
    }

    const stateObj = {
      userId,
      workspaceId: workspaceId || "",
      origin,
    };
    const state = Buffer.from(JSON.stringify(stateObj)).toString("base64");

    const githubUrl = `https://github.com/login/oauth/authorize?client_id=${process.env.GITHUB_CLIENT_ID}&scope=repo,user:email,workflow&state=${state}`;
    res.redirect(githubUrl);
  } catch (err) {
    console.error("githubAuth error:", err);
    res.redirect(`${process.env.FRONTEND_URL || "http://localhost:5173"}?github_error=${encodeURIComponent(err.message)}`);
  }
}

/**
 * Handles callback from GitHub OAuth
 */
export async function githubCallback(req, res) {
  try {
    const { code, state, error, error_description } = req.query;

    let parsedState = { origin: process.env.FRONTEND_URL || "http://localhost:5173", workspaceId: "", userId: null };
    if (state) {
      try {
        parsedState = JSON.parse(Buffer.from(state, "base64").toString("utf-8"));
      } catch {}
    }

    const targetOrigin = parsedState.origin.replace(/\/+$/, "");
    const wsTarget = parsedState.workspaceId ? `/workspace/${parsedState.workspaceId}` : "";

    if (error) {
      console.error("GitHub returned OAuth error:", error, error_description);
      return res.redirect(`${targetOrigin}${wsTarget}?github_error=${encodeURIComponent(error_description || error)}`);
    }

    if (!code) {
      return res.redirect(`${targetOrigin}${wsTarget}?github_error=missing_code`);
    }

    // 1. Exchange code for GitHub access token
    const tokenRes = await axios.post(
      "https://github.com/login/oauth/access_token",
      {
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
      },
      {
        headers: { Accept: "application/json" },
        timeout: 15000,
      }
    );

    const ghAccessToken = tokenRes.data.access_token;
    if (!ghAccessToken) {
      const errMsg = tokenRes.data.error_description || tokenRes.data.error || "Failed to acquire GitHub token";
      return res.redirect(`${targetOrigin}${wsTarget}?github_error=${encodeURIComponent(errMsg)}`);
    }

    // 2. Fetch user profile from GitHub API
    const userRes = await axios.get("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${ghAccessToken}`,
        "User-Agent": "Vocodeai-App",
      },
      timeout: 10000,
    });

    const ghUser = userRes.data;

    // 3. Update MongoDB user record
    if (parsedState.userId) {
      await User.findByIdAndUpdate(parsedState.userId, {
        githubId: String(ghUser.id),
        githubUsername: ghUser.login,
        githubAccessToken: ghAccessToken,
        githubAvatar: ghUser.avatar_url,
      });

      // Seamlessly sync credentials to all active containers and workspace git repos
      await updateGitCredentialsForUser(parsedState.userId);
    }

    // 4. Redirect seamlessly back to project workspace
    res.redirect(
      `${targetOrigin}${wsTarget}?github=connected&username=${encodeURIComponent(ghUser.login)}&avatar=${encodeURIComponent(ghUser.avatar_url || "")}`
    );
  } catch (err) {
    console.error("GitHub OAuth callback error:", err);
    res.redirect(
      `${process.env.FRONTEND_URL || "http://localhost:5173"}?github_error=${encodeURIComponent(err.message)}`
    );
  }
}

/**
 * Returns current user's GitHub connection status
 */
export async function getGithubStatus(req, res) {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) return res.status(404).json({ error: "User not found" });

    res.json({
      connected: !!user.githubAccessToken,
      username: user.githubUsername || null,
      avatar: user.githubAvatar || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Disconnects GitHub from user account
 */
export async function disconnectGithub(req, res) {
  try {
    await User.findByIdAndUpdate(req.user.id, {
      githubId: null,
      githubUsername: null,
      githubAccessToken: null,
      githubAvatar: null,
    });
    await updateGitCredentialsForUser(req.user.id);
    res.json({ success: true, message: "GitHub account disconnected" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Connects GitHub using a Personal Access Token directly (Instant 1-click fallback)
 */
export async function connectGithubToken(req, res) {
  try {
    const { token } = req.body;
    if (!token || !token.trim()) {
      return res.status(400).json({ error: "GitHub token is required" });
    }

    const cleanToken = token.trim();

    // Verify token with GitHub
    const userRes = await axios.get("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        "User-Agent": "Vocodeai-App",
      },
      timeout: 10000,
    });

    const ghUser = userRes.data;

    await User.findByIdAndUpdate(req.user.id, {
      githubId: String(ghUser.id),
      githubUsername: ghUser.login,
      githubAccessToken: cleanToken,
      githubAvatar: ghUser.avatar_url,
    });

    // Automatically configure git credentials across containers and workspaces
    await updateGitCredentialsForUser(req.user.id);

    res.json({
      success: true,
      message: `Connected successfully to @${ghUser.login}`,
      username: ghUser.login,
      avatar: ghUser.avatar_url,
    });
  } catch (err) {
    console.error("connectGithubToken error:", err.message);
    const msg = err.response?.data?.message || err.message || "Invalid GitHub token";
    res.status(400).json({ error: `GitHub Verification Failed: ${msg}` });
  }
}

/**
 * Fetch current user profile
 */
export async function getProfile(req, res) {
  try {
    const user = await User.findById(req.user.id).select(
      "-passwordHash -refreshToken -resetOTP -resetOTPExpiry"
    );
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch profile: " + err.message });
  }
}

/**
 * Update user profile details
 */
export async function updateProfile(req, res) {
  try {
    const { firstName, lastName, phone, avatar } = req.body;
    const updates = {};
    if (firstName !== undefined) updates.firstName = firstName.trim();
    if (lastName !== undefined) updates.lastName = lastName.trim();
    if (phone !== undefined) updates.phone = phone.trim();
    if (avatar !== undefined) updates.avatar = avatar;

    const updatedUser = await User.findByIdAndUpdate(req.user.id, updates, {
      new: true,
    }).select("-passwordHash -refreshToken -resetOTP -resetOTPExpiry");

    if (!updatedUser) return res.status(404).json({ error: "User not found" });

    res.json({
      success: true,
      message: "Profile updated successfully",
      user: updatedUser,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to update profile: " + err.message });
  }
}

/**
 * Change account password
 */
export async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ error: "Current password and new password are required" });
    }

    if (newPassword.length < 6) {
      return res
        .status(400)
        .json({ error: "New password must be at least 6 characters" });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    if (user.passwordHash) {
      const match = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!match) {
        return res.status(400).json({ error: "Incorrect current password" });
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordHash = passwordHash;
    await user.save();

    res.json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    res.status(500).json({ error: "Failed to change password: " + err.message });
  }
}

function calculateDirSize(dirPath) {
  let total = 0;
  try {
    if (!fs.existsSync(dirPath)) return 0;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      try {
        if (entry.isDirectory()) {
          total += calculateDirSize(fullPath);
        } else if (entry.isFile()) {
          const stats = fs.statSync(fullPath);
          total += stats.size;
        }
      } catch {}
    }
  } catch {}
  return total;
}

/**
 * Real-time storage quota and cloud sandbox usage calculation
 */
export async function getStorageUsage(req, res) {
  try {
    const userId = req.user.id;
    const userDir = path.join(getWorkspacesRoot(), String(userId));
    const usedBytes = calculateDirSize(userDir);

    const [workspaceCount, user] = await Promise.all([
      Workspace.countDocuments({ userId }),
      User.findById(userId).select("plan planExpiresAt").lean(),
    ]);

    const planConfig = getPlanConfig(user);
    const maxBytes = planConfig.limits.storageBytes;
    const maxGB = maxBytes / (1024 * 1024 * 1024);
    const usedMB = (usedBytes / (1024 * 1024)).toFixed(1);
    const usedGB = (usedBytes / (1024 * 1024 * 1024)).toFixed(2);
    const percent = Math.min(100, Math.round((usedBytes / maxBytes) * 100));

    res.json({
      success: true,
      planId: planConfig.id,
      planName: planConfig.name,
      usedBytes,
      usedFormatted:
        usedBytes > 1024 * 1024 * 1024 ? `${usedGB} GB` : `${usedMB} MB`,
      maxFormatted: planConfig.limits.storageLabel,
      percentUtilized: percent,
      availableFormatted: `${Math.max(0, maxGB - Number(usedGB)).toFixed(1)} GB`,
      workspaceCount,
      maxWorkspaces: planConfig.limits.maxWorkspaces,
      containerMemoryLabel: planConfig.limits.containerMemoryLabel,
      containerIdleLabel: planConfig.limits.containerIdleLabel,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to calculate storage quota: " + err.message });
  }
}
