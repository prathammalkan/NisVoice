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
          className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F5F6] dark:bg-[#0D0E11] px-6 text-[#111315] dark:text-[#F3F4F6]"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#E4E6EB] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#16181D] p-6 text-center chassis-shadow space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-[19px] font-bold tracking-[-0.02em]">
                Something went wrong
              </h1>
              <p className="text-[13px] leading-relaxed text-[#575F6B] dark:text-slate-300">
                Your on-device vault remains intact in local storage. Retry rendering this view or reload NisVoice.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                data-testid="error-boundary-retry"
                onClick={this.handleRetry}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#1648F5] dark:bg-[#2554EB] px-4 py-2.5 text-[13px] font-semibold text-white active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" />
                Try again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E4E6EB] dark:border-white/10 px-4 py-2.5 text-[13px] font-semibold text-[#111315] dark:text-[#F3F4F6]"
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
