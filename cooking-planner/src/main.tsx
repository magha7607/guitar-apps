import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { routeFromShareQuery } from "./lib/share";
import "./styles.css";

// Shared links carry their content in the query string, which survives link
// previews and redirects better than a hash.
const shared = routeFromShareQuery(location.search);
if (shared) {
  const params = new URLSearchParams(location.search);
  for (const key of ["recipe", "servings", "menu"]) params.delete(key);
  const rest = params.toString();
  history.replaceState(null, "", `${location.pathname}${rest ? `?${rest}` : ""}${shared}`);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then((reg) => {
      // Installed apps can stay open for days.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => undefined);
      });
    }).catch(() => undefined);
  });
}
