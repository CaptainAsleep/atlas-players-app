// Waiver link page entry (2026-12-18): /sign/?t={token}. Each adult on a
// guest checkout order who didn't sign at checkout gets this link in their
// confirmation email. No sign-in, no install prompt, no app shell.
import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "../hooks/useTheme";
import WaiverLinkPage from "./WaiverLinkPage";
import "../index.css";
import "./guest.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <WaiverLinkPage />
    </ThemeProvider>
  </React.StrictMode>
);
