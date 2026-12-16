
import ReactDOM from "react-dom/client";
import App from "./App";
import { HashRouter } from "react-router-dom";

import { FirebaseUIProvider } from "@firebase-oss/ui-react";
import { firebaseUI } from "./Services/firebase/config";
// 2026-12-03: one Google Analytics page view per route.
import GooglePageViews from "./Services/analytics/googleAnalytics";
// 2026-12-12: PostHog feature usage and time per feature (events only).
import FeatureAnalytics from "./Services/analytics/FeatureAnalytics";

// 2026-12-08: tokens, reset and shared pieces (was index.css).
import "./Css/base.css";
// 2026-12-10: button words shrink to fit instead of being cut off.
import { startFittingButtonText } from "./Data/fitButtonText";
// 2026-12-16 (Shaq, round 17): sound works on phones after the first tap.
import { unlockAudioOnFirstTouch } from "./Data/soundPresets";
unlockAudioOnFirstTouch();
import "@firebase-oss/ui-styles/dist.min.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <HashRouter>
    {/* 2026-12-03: inside HashRouter so it sees every route change. */}
    <GooglePageViews />
    <FeatureAnalytics />
    <FirebaseUIProvider ui={firebaseUI}>
      <App />
    </FirebaseUIProvider>
  </HashRouter>
);

startFittingButtonText();
