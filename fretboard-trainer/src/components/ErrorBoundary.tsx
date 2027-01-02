import { Component, type ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="panel stack" role="alert">
        <h1>This screen could not load</h1>
        <p className="stats">Your progress is safe on this device. Reload to try again.</p>
        <button type="button" className="primary" onClick={() => location.reload()}>Reload</button>
      </section>
    );
  }
}
