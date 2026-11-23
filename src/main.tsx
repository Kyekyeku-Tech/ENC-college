import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import App from "./App";
import InstallApp from "./InstallApp";
import { registerServiceWorker } from "./pwa";
import "./styles.css";
registerServiceWorker();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <InstallApp />
  </React.StrictMode>,
);
