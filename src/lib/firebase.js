import { initializeApp } from "firebase/app";
import { getFirestore, disableNetwork, enableNetwork } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
// The guest checkout page (src/guest) adds App Check (reCAPTCHA) to it.
export { app };
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);

// Installed PWAs (iOS especially) can come back from the background with
// Firestore's connection silently dead: it still thinks it's online, so
// listeners already running keep their last data, but any NEW listener
// (opening a player profile, say) waits forever for a first snapshot.
// Closing and reopening the app was the only fix. Bouncing the network
// forces Firestore to rebuild the connection and resend every pending
// listen. Queued writes are kept and resent; listeners just get a brief
// from-cache snapshot first.
export function reconnectFirestore() {
  return disableNetwork(db).then(() => enableNetwork(db)).catch((err) => {
    console.error("reconnectFirestore error:", err);
  });
}

// Only after a real absence (30s+), so quick app switches don't churn it.
const RECONNECT_AFTER_HIDDEN_MS = 30 * 1000;
let hiddenAt = 0;
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
    } else if (hiddenAt && Date.now() - hiddenAt >= RECONNECT_AFTER_HIDDEN_MS) {
      hiddenAt = 0;
      reconnectFirestore();
    }
  });
}
