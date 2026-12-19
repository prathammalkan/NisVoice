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
          backgroundColor: "#F2F4F8",
          color: "#111318",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <title>Something went wrong — NisVoice</title>
        <main
          role="alert"
          style={{
            width: "100%",
            maxWidth: "360px",
            textAlign: "center",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: "56px",
              height: "56px",
              margin: "0 auto 18px",
              borderRadius: "20px",
              backgroundColor: "rgba(200, 30, 30, 0.1)",
              color: "#C81E1E",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 700,
            }}
          >
            !
          </div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: "0 0 10px" }}>
            Something went wrong
          </h1>
          <p
            style={{
              fontSize: "14px",
              color: "#525A66",
              margin: "0 0 24px",
              lineHeight: 1.55,
            }}
          >
            NisVoice ran into an unexpected problem. Your encrypted local data was not modified.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <button
              type="button"
              onClick={handleRecover}
              style={{
                minHeight: "46px",
                border: 0,
                borderRadius: "9999px",
                backgroundColor: "#1648F5",
                color: "#FFFFFF",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                padding: "12px 20px",
              }}
            >
              Return to Capture
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                minHeight: "44px",
                border: 0,
                borderRadius: "9999px",
                backgroundColor: "transparent",
                color: "#525A66",
                fontSize: "13px",
                fontWeight: 500,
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
