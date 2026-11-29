// Browser configuration contains only public endpoints and publishable keys.
export function onlineConfig(hostname) {
  if (hostname === "portal-playhouse-prod.vercel.app") {
    return {
      url: "https://gcwjmfnyomhrkuegszkl.supabase.co",
      publishableKey: "sb_publishable_keTPV7pslu0kTiP7VeTEUw_P9WYFA9x",
      runtimeUrl: "wss://portal-runtime-production.levon-adam.workers.dev/connect",
      storageKey: "portal-playhouse-production-auth",
    };
  }
  return {
    url: "https://cszopjtqhjkvgioebmha.supabase.co",
    publishableKey: "sb_publishable_WKP5UWyKTsnJI2HWFf68CQ_E7euuZBo",
    runtimeUrl: "wss://portal-runtime-dev.levon-adam.workers.dev/connect",
    storageKey: "portal-playhouse-dev-auth",
  };
}
