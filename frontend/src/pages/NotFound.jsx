import React from "react";
import { Link } from "react-router-dom";
import VocodeLogo from "../components/common/VocodeLogo";

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100vh",
        width: "100%",
        backgroundColor: "#020B08",
        color: "#E5E7EB",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        textAlign: "center",
        fontFamily: "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      }}
    >
      <VocodeLogo size={52} glow />
      <p
        style={{
          marginTop: "24px",
          fontSize: "12px",
          letterSpacing: "0.22em",
          textTransform: "uppercase",
          color: "#43E65C",
          fontWeight: 700,
        }}
      >
        404 — Route Not Found
      </p>
      <h1
        style={{
          marginTop: "10px",
          fontSize: "clamp(1.75rem, 4vw, 2.75rem)",
          fontWeight: 800,
          color: "#FFFFFF",
          lineHeight: 1.15,
        }}
      >
        This sandbox doesn&apos;t exist.
      </h1>
      <p
        style={{
          marginTop: "12px",
          maxWidth: "460px",
          fontSize: "15px",
          lineHeight: 1.6,
          color: "#9CA3AF",
        }}
      >
        The page you&apos;re looking for may have moved or never existed on Vocodeai.
      </p>
      <div
        style={{
          marginTop: "28px",
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          justifyContent: "center",
        }}
      >
        <Link
          to="/"
          style={{
            padding: "11px 22px",
            borderRadius: "999px",
            backgroundColor: "#43E65C",
            color: "#020B08",
            fontWeight: 700,
            fontSize: "14px",
            textDecoration: "none",
          }}
        >
          Back to Vocodeai Home
        </Link>
        <Link
          to="/docs"
          style={{
            padding: "11px 22px",
            borderRadius: "999px",
            border: "1px solid rgba(67, 230, 92, 0.35)",
            color: "#E5E7EB",
            fontWeight: 600,
            fontSize: "14px",
            textDecoration: "none",
          }}
        >
          Read Documentation
        </Link>
      </div>
    </main>
  );
}
