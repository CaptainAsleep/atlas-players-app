// Guest checkout page entry (Phase C, 2026-12-10): /book/?e={eventId}.
// A separate, small entry: no sign-in, no install prompt, no app shell.
import React from "react";
import ReactDOM from "react-dom/client";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { app } from "../lib/firebase";
import { ThemeProvider } from "../hooks/useTheme";
import GuestCheckout from "./GuestCheckout";
import "../index.css";
import "./guest.css";

// reCAPTCHA (App Check): the checkout functions refuse calls without it.
// reCAPTCHA Enterprise (Google Cloud Fraud Defense) score-based Web key;
// classic v3 keys are deprecated (2026-12-10). The key is public; set
// VITE_RECAPTCHA_SITE_KEY in the build.
const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
if (siteKey) {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <GuestCheckout appCheckReady={!!siteKey} />
    </ThemeProvider>
  </React.StrictMode>
);
