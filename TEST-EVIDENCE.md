# Verification evidence

Verified locally on Node.js 24.24.0: **29/29 contract tests passed** against the exact embedded Code node bodies. 18/18 expected statuses and independent summary matched; 12 mock attempts. Final JSON matches included report.

## Actual native n8n 2.50.24 — verified

- Official npm package fetched; full dependency installation was killed (exit 137) before all post-install steps. The CLI itself reported version 2.50.24. Initial import was blocked by missing SQLite binding; invoking sqlite3's own prebuild installation recovered its native driver.
- Imported the workflow via n8n server CLI into a fresh isolated temporary profile. Re-exported and verified exactly one workflow, inactive, with seven nodes.
- Executed that imported workflow via n8n's own `execute --id ... --rawOutput`.
- Native raw result indicated success and finished=true, with all seven nodes actually executed. Independently extracted the Redacted audit node output and compared the full object against the checked-in local contract report; exact equality.
- [Sanitized native verification receipt](fixtures/native-n8n-result.json) contains runtime, import/execute flags, graph count, record totals and report comparison. Raw runtime metadata is not included in the package. Temporary test profile was removed.
- Reproduce with `N8N_BIN=/path/to/n8n node smoke-n8n.mjs` (or omit variable if n8n on PATH).

This proves the supplied mock workflow ran in that specific n8n CLI runtime, not a production deployment, exhaustive version compatibility, production durability or external integrations. No real orders, contacts, credential, payment, actual approval or public webhook used. Dependency installation health and CVE audit are not established; use your own properly installed and supported n8n version for production.
