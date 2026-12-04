import crypto from "crypto";
import jwt from "jsonwebtoken";

export function generateAccessToken(user) {
  return jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
}

export const REFRESH_TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  };
}

export function generateRefreshToken(user) {
  return jwt.sign(
    { id: user._id, jti: crypto.randomUUID() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "30d" }
  );
}

export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch (err) {
    return null;
  }
}

const MAX_ACTIVE_REFRESH_TOKENS = 15;
const ROTATE_THRESHOLD_SECONDS = 7 * 24 * 60 * 60; // Rotate only when < 7 days remain

export function addRefreshTokenToUser(user, token) {
  if (!user || !token) return;
  const existing = Array.isArray(user.refreshTokens) ? user.refreshTokens : [];
  // Prune expired tokens so old sessions don't accumulate
  const active = existing.filter((t) => t !== token && verifyRefreshToken(t) !== null);
  active.push(token);
  user.refreshTokens = active.slice(-MAX_ACTIVE_REFRESH_TOKENS);
  user.refreshToken = token;
}

export function hasValidRefreshToken(user, token) {
  if (!user || !token) return false;
  if (user.refreshToken === token) return true;
  return Array.isArray(user.refreshTokens) && user.refreshTokens.includes(token);
}

export function removeRefreshTokenFromUser(user, token) {
  if (!user || !token) return;
  if (Array.isArray(user.refreshTokens)) {
    user.refreshTokens = user.refreshTokens.filter((t) => t !== token);
  }
  if (user.refreshToken === token) {
    user.refreshToken =
      Array.isArray(user.refreshTokens) && user.refreshTokens.length > 0
        ? user.refreshTokens[user.refreshTokens.length - 1]
        : null;
  }
}

export function shouldRotateRefreshToken(decoded) {
  if (!decoded || typeof decoded.exp !== "number") return false;
  const remainingSeconds = decoded.exp - Math.floor(Date.now() / 1000);
  return remainingSeconds < ROTATE_THRESHOLD_SECONDS;
}
