import { inject } from "@vercel/analytics";
import { injectSpeedInsights } from "@vercel/speed-insights";
import { hasAnalyticsConsent, trackLandingVisitOnce } from "./analytics/analytics";
import { App } from "./app";
import { isArcadeMode } from "./embed";
import { wakeBackend } from "./net/wakeBackend";
import { initGlobalCursor } from "./ui/globalCursor";

let analyticsStarted = false;
function startAnalytics(): void {
  if (analyticsStarted || !hasAnalyticsConsent()) return;
  analyticsStarted = true;
  const beforeSend = <T>(event: T) => hasAnalyticsConsent() ? event : null;
  inject({ mode: import.meta.env.DEV ? "development" : "production", beforeSend });
  injectSpeedInsights({ beforeSend });
  trackLandingVisitOnce();
}

window.dvConsent?.onChange(startAnalytics);
startAnalytics();

if (!isArcadeMode()) wakeBackend();

const cursor = initGlobalCursor();

function showFailure(): void {
  const status = document.createElement("p");
  status.id = "boot-status";
  status.setAttribute("role", "status");
  status.style.cssText = "position:fixed;z-index:30;top:1.25rem;left:1.25rem;right:1.25rem;margin:0;color:#e4edf5;font:1rem/1.5 system-ui,sans-serif";
  status.textContent = "The game could not load. Check your connection and that your browser supports WebGL, then reload to retry.";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Reload to retry";
  button.onclick = () => location.reload();
  status.append(button);
  document.body.append(status);
}

try {
  const app = new App(cursor);
  app.start();
  document.body.classList.add("game-active");
} catch {
  cursor.hide();
  showFailure();
}
