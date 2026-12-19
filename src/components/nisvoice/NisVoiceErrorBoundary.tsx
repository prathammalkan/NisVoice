"use client";

import React, { Component, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class NisVoiceErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    // Log minimal diagnostic without surfacing internal stack traces to UI
    console.error("NisVoice render recovery:", error.message || "Unexpected render error");
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="app-error-fallback"
          className="flex min-h-dvh flex-col items-center justify-center bg-[var(--nv-canvas)] px-6 text-[var(--nv-ink)]"
        >
          <div className="w-full max-w-sm text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[var(--nv-danger-soft)] text-[var(--nv-danger)]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-[22px] font-bold tracking-[-0.02em]">
                Something went wrong
              </h1>
              <p className="text-[14px] leading-relaxed text-[var(--nv-muted)]">
                Your on-device Vault remains intact in local storage. Retry rendering or reload NisVoice.
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                data-testid="error-boundary-retry"
                onClick={this.handleRetry}
                className="nv-btn-primary w-full text-[14px]"
              >
                <RotateCcw className="h-4 w-4" />
                Return to Capture
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="nv-btn-tertiary w-full text-[13px] text-[var(--nv-muted)]"
              >
                Reload Vault
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
