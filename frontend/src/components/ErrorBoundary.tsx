"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

import { APP_NAME } from "@/lib/constants";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: null };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Intentionally avoid console logging in production UI; surface a safe message instead.
    void errorInfo;
    void error;
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl p-6">
          <p className="text-small font-semibold text-text-primary">{APP_NAME}</p>
          <h1 className="text-title text-text-primary mt-2">Something went wrong</h1>
          <p className="text-body text-text-secondary mt-2">
            Please refresh the page. If the problem continues, contact an administrator.
          </p>
          {this.state.message ? (
            <p className="text-micro text-muted mt-3 rounded-lg border border-border bg-surface-1 p-2 font-mono">
              {this.state.message}
            </p>
          ) : null}
        </div>
      );
    }

    return this.props.children;
  }
}
