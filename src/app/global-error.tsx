"use client";

import React, { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("Global error boundary triggered:", error?.message || "Unexpected application error");
  }, [error]);

  const handleRecover = () => {
    if (typeof retry === "function") {
      retry();
      return;
    }
    if (typeof reset === "function") {
      reset();
      return;
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#F4F5F6",
          color: "#111315",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <title>Something went wrong — NisVoice</title>
        <main
          role="alert"
          style={{
            width: "100%",
            maxWidth: "380px",
            backgroundColor: "#FFFFFF",
            border: "1px solid #E4E6EB",
            borderRadius: "24px",
            padding: "24px",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px" }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: "14px", color: "#575F6B", margin: "0 0 20px", lineHeight: 1.5 }}>
            NisVoice ran into an unexpected problem. Your encrypted local data was not modified.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <button
              type="button"
              onClick={handleRecover}
              style={{
                minHeight: "44px",
                border: "1px solid transparent",
                borderRadius: "12px",
                backgroundColor: "#1648F5",
                color: "#FFFFFF",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                padding: "10px 16px",
              }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                minHeight: "44px",
                border: "1px solid #E4E6EB",
                borderRadius: "12px",
                backgroundColor: "#FFFFFF",
                color: "#111315",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                padding: "10px 16px",
              }}
            >
              Reload App
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
