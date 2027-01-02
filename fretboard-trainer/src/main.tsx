import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { startServiceWorker } from "./pwa/updates";
import "./styles/app.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

startServiceWorker();
