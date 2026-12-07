import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./index.css";

if (import.meta.env.VITE_APP_ENV === "local") {
  const marker = document.createElement("div");
  marker.textContent = "LOCAL DEVELOPMENT · SHARED DATABASE";
  marker.setAttribute("role", "status");
  marker.style.cssText = "position:fixed;bottom:0;right:0;z-index:9999;padding:6px 10px;background:#7c2d12;color:#fff;font:600 11px system-ui;border-top-left-radius:6px";
  document.body.appendChild(marker);
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
