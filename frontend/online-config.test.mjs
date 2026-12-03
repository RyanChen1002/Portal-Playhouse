import assert from "node:assert/strict";
import test from "node:test";
import { onlineConfig } from "./online-config.js";

test("only the official production host uses the production services", () => {
  const production = onlineConfig("portal-playhouse-prod.vercel.app");
  assert.equal(new URL(production.url).hostname, "gcwjmfnyomhrkuegszkl.supabase.co");
  assert.equal(production.runtimeUrl, "wss://portal-runtime-production.levon-adam.workers.dev/connect");

  for (const hostname of ["127.0.0.1", "portal-playhouse-frontend.vercel.app", "preview.vercel.app"]) {
    const dev = onlineConfig(hostname);
    assert.equal(new URL(dev.url).hostname, "cszopjtqhjkvgioebmha.supabase.co");
    assert.equal(dev.runtimeUrl, "wss://portal-runtime-dev.levon-adam.workers.dev/connect");
    assert.notEqual(dev.storageKey, production.storageKey);
    assert.notEqual(dev.publishableKey, production.publishableKey);
  }
});
