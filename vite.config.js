import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt", // don't auto-swap a new SW in silently — with live Stripe checkouts possibly in progress, updates are surfaced via useSWUpdate + a tap-to-refresh toast instead (see src/hooks/useSWUpdate.js)
      includeAssets: ["apple-touch-icon.png", "favicon-32.png", "favicon-16.png", "logo.jpg"],
      manifest: {
        name: "Atlas",
        short_name: "Atlas",
        description: "Find airsoft fields and events near you.",
        theme_color: "#002C48", // matches the app's ink/brand token
        background_color: "#F2F2ED", // matches the app's page background — keeps the splash screen from flashing a mismatched color before the app paints
        display: "standalone",
        start_url: "/",
        scope: "/",
        // Tells Chromium browsers (Android Chrome, Edge) to capture any
        // link within scope into the installed PWA instead of opening a
        // regular browser tab — this is the actual mechanism a shared
        // link needs to launch the installed app rather than the site.
        // Has no effect on iOS Safari at all; see the note in App.jsx's
        // shareContent function for why that's a real platform wall, not
        // a missing setting.
        handle_links: "preferred",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Caches the built app shell (JS/CSS/HTML/icons) so the app launches
        // instantly and works offline for anything already loaded. This is
        // app-shell caching, not full offline data sync — live Firestore
        // data still needs a real connection. Full offline mode (queued
        // actions, offline QR check-in, etc.) is separate, bigger work.
        globPatterns: ["**/*.{js,css,html,png,svg,woff2}"],
        // The mini game brings its own 3D library. Nobody downloads it until
        // they open the game (see its runtimeCaching rule below).
        globIgnores: ["**/call-your-hits-*.js"],
        // The service worker answers every page load with the app shell
        // (index.html). The guest checkout page must load as itself, even
        // for someone who has the app installed.
        navigateFallbackDenylist: [/^\/book\//, /^\/sign\//],
        runtimeCaching: [
          // Mini game (2026-12-29): kept once opened, so it still plays with
          // no signal.
          {
            urlPattern: /\/assets\/(call-your-hits|hit-(h\d|boss))-[^/]+\.(js|mp3)$/,
            handler: "CacheFirst",
            options: { cacheName: "mini-game", expiration: { maxEntries: 12 } },
          },
          // Skin art (2026-12-28): not in the precache, so nobody downloads
          // skins they never see; kept once shown, so an equipped skin
          // still looks right offline.
          {
            urlPattern: /\/assets\/(black-ice|forest-bronze|tokyo-night|ucp|black-mire)-(head|hero)-[^/]+\.webp$/,
            handler: "CacheFirst",
            options: { cacheName: "skin-art", expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: { cacheName: "google-fonts-stylesheets" },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-webfonts",
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  base: "/",
  // Three pages: the app (index.html), the guest checkout (book/index.html,
  // Phase C) and the waiver link page (sign/index.html, 2026-12-18). The two
  // small entries share the app's components.
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        book: fileURLToPath(new URL("./book/index.html", import.meta.url)),
        sign: fileURLToPath(new URL("./sign/index.html", import.meta.url)),
      },
    },
  },
});
