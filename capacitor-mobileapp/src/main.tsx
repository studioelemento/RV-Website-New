import { Component, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

class ErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error: `${error.name}: ${error.message}\n${error.stack ?? ""}` };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("App ErrorBoundary:", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <main style={{ padding: 24, fontFamily: "monospace", whiteSpace: "pre-wrap", color: "#991b1b" }}>
          <h2>Workspace Error</h2>
          <p>{this.state.error}</p>
        </main>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
