# Backend and Shared Security Check

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.2 | 11/28/2026 | Added a follow-up review of future security risks, brittleness, and dependencies (v0.1 added the initial security review). |

## Summary

The initial review identified no confirmed vulnerabilities. A follow-up review found one conditional security vulnerability, one future authentication risk, and one reliability defect. No reportable dependency over-use or under-declaration was found. Hosted settings and deployment-event permissions were not independently verified.

## Scope and Method

The security-review agent reviewed backend and shared code, Supabase migrations and configuration, dependency pins, and relevant tests. The review was local and did not contact hosted services. The contents of local environment files were not accessed.

## Initial Review Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|

The initial review identified no confirmed issues to rank.

## Follow-up Review: Future Risks, Brittleness, and Dependencies

The follow-up review assessed latent security risks, brittle behavior under strain, and dependency over- or under-use.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | `.github/workflows/smoke.yml`; `scripts/smoke-frontend.mjs` | 29-35; 11-17 | Smoke test may send the Vercel deployment-bypass secret to an untrusted URL or cross-origin redirect. Conditional on attacker control of the deployment URL or redirect. | 9/10 |
| 2 | 🟡 MEDIUM | `supabase/config.toml`; `doc/checklists/supabase-hosted-setup.md` | 223-231; 55-64, 191-195 | Email confirmation is disabled in documented hosted settings, allowing accounts with unverified email addresses. Future identity-abuse risk; hosted settings were not verified. | 8/10 |
| 3 | 🟡 MEDIUM | `runtime/src/auth.ts`; `shared/client/world.ts`; `runtime/test/auth.test.ts` | 29-30, 62-76, 103-112; 428-431; 212-245 | JWKS refresh cooldown suppresses retries after a failed fetch and can prolong login failures during a transient outage or key rotation. Reliability defect, not a security vulnerability. | 9/10 |

### 1. Smoke-test secret forwarding

**Status:** Conditional vulnerability. The workflow accepts `SMOKE_BASE_URL` from a deployment-status event URL or manual input and passes the optional Vercel bypass secret to the smoke script. The script sends the secret in a request header and follows redirects without checking the destination. A local-only redirect check confirmed that Node's `fetch` forwards this custom header across a redirect.

**Potential impact:** If an event producer can supply an attacker-controlled deployment URL, or the supplied preview redirects to an attacker-controlled host, the smoke job could disclose the bypass secret and grant access to protected previews.

**Recommendation:** Allowlist expected Vercel deployment hosts, reject cross-origin redirects, and attach the bypass header only after validating the destination. Validate manual workflow inputs the same way.

### 2. Hosted email ownership

**Status:** Future risk; the production checklist is incomplete, and hosted settings were not independently verified. Local configuration disables email confirmation, and the hosted setup checklist calls for confirmation to be off and says production should use the same settings.

**Potential impact:** A person could register using an email address they do not own, enabling identity squatting or impersonation if later features treat the address as verified. This finding does not establish takeover of an existing account.

**Recommendation:** Require email confirmation in real-user environments, or explicitly treat email addresses as unverified and never use them as proof of identity or authorization.

### 3. JWKS refresh under outages and key rotation

**Status:** Confirmed reliability defect, not a security vulnerability. The verifier sets `lastAttempt` before fetching keys and suppresses refresh attempts for 60 seconds after any attempt, including failures. Tests cover the cooldown and a rotated-in key being rejected until the cooldown expires. The client does not retry a failed initial connection automatically.

**Potential impact:** A brief JWKS outage on a player's first connection can cause repeated `SERVICE_UNAVAILABLE` responses while refresh is suppressed. A newly rotated key can also be rejected during the cooldown.

**Recommendation:** Use bounded backoff that retries transient initial fetch failures sooner, preserve single-flight/rate protection for unknown key IDs, and align initial-connection recovery with the verifier's retry window.

### Dependency assessment

No reportable production dependency over-use or under-declaration was found. The reviewed workspace dependencies are declared and pinned to exact versions in the manifests and lockfile. A locally reported extraneous package was not declared in those files.

## Verification

The initial security review reported these checks as passing:

- `npm test` — 443 tests.
- Runtime tests — 50 tests.
- Typecheck.

The follow-up review also reported `npm ls --workspaces --depth=0` resolving declared workspace dependencies and a local-only redirect-header check. No hosted endpoint was contacted. Database and integration tests were not run.

## Limitations

- Deployed configuration and hosted service settings were not independently verified.
- Database and integration test coverage was not exercised, and destructive tests were not run.
- Actual deployment-event permissions and event URL provenance were not verified; the smoke-test finding is conditional on those controls.
- The review did not read `.env.development.local`, signing-key files, or secret values.
- This report records findings from the reviewed scope and should not be treated as proof that no undiscovered security issues exist.

## Reviewer Signature

- **Agent:** Security-review subagent
- **Model:** GPT-6 Luna (selected by Copilot Fusion)
- **Date:** 11/28/2026

### Follow-up Review Signature

- **Agent:** Security-review subagent
- **Model:** GPT-6 Luna (selected by Copilot Fusion)
- **Date:** 11/28/2026
