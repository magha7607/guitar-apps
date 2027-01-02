import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ConceptApp, { conceptActive } from "./concepts/ConceptApp";
import "./styles.css";

function useLocationKey() {
  const [key, setKey] = useState(() => location.href);
  useEffect(() => {
    const sync = () => setKey(location.href);
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  return key;
}

function Root() {
  useLocationKey();
  if (conceptActive()) return <ConceptApp />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { scope: "/" });
  });
}
