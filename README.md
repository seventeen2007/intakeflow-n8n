# IntakeFlow for n8n · v1.0.0

**Manual, synthetic order/intake workflow with validation, idempotency, approval routing, bounded retry and redacted evidence.**

This is an original independent AI-assisted Fin Studio demonstration, **not client work, a running production service, real orders, real approvals, or proof of fully durable delivery**. Unlike a generic template collection, this workflow has one consistent end-to-end contract with test fixtures and auditable failure behavior.

## Run the actual n8n workflow

The release includes `intakeflow.workflow.json` with seven connected built-in nodes: Manual Trigger and six Code v2 nodes written in JavaScript. No credentials, external integrations, webhook, schedule, community nodes or paid service.

In a **new local/test n8n instance** (not an existing production account):

1. Import the JSON through the editor's Workflow menu → Import JSON (name varies by release).
2. Leave the workflow unpublished/inactive. Open the canvas and confirm the first node is the manual trigger.
3. Execute the workflow manually. Inspect the final **Redacted audit** node.
4. Expected: 18 input events; 5 mock successes, 5 invalid, 2 duplicates, 1 conflict, 3 approval pending, and 2 dead-letter; 12 mock attempts.
5. No external service is called. Approval entries are holds, not approved orders. Dead-letter entries are an **in-memory report** only.
6. To try different test events, edit the Synthetic batch node in the test editor or edit `fixtures/events.json` and rerun `node build-workflow.mjs` before importing into a fresh draft.

### Self-hosted server CLI

The server-side n8n CLI can import workflows from local files and execute them by ID. Use a new, isolated profile/database. Do not import over a shared database. On an installed n8n instance:

```bash
n8n import:workflow --input=intakeflow.workflow.json
n8n export:workflow --all --output=imported.json
# Find this workflow's generated ID in the newly exported isolated file.
n8n execute --id <generated-workflow-id>
```

No publish command is necessary. The workflow has `active:false`, no trigger other than Manual Trigger, and reduced data-saving settings. Instance behavior varies; inspect settings before using any customer information. Do not use real customer information in this demo.

**Official compatibility references** (checked 1 January 2027):

- [n8n workflow JSON export/import](https://docs.n8n.io/workflows/export-import/)
- [n8n server CLI](https://docs.n8n.io/hosting/cli-commands/)
- [n8n Code node, version 2](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.code/)
- [n8n current-node input functions](https://docs.n8n.io/code/builtin/current-node-input/)

## Run local contract tests without installing n8n

Use Node.js 20+.

```bash
node build-workflow.mjs
node run-contract.mjs
node --test tests/contract.test.mjs
node run-contract.mjs fixtures/events.json > fresh-report.json
cmp fresh-report.json fixtures/report.json
```

The harness executes the **exact Code node JavaScript stored in the importable JSON**, using a narrow local mock of n8n's documented input functions. It validates the graph, source parity, final evidence and error behavior. It is not an n8n process or a security sandbox and should not execute arbitrary untrusted workflow code.

## Architecture

```mermaid
flowchart LR
    A[Manual Trigger] --> B[Synthetic batch]
    B --> C[Validate schema]
    C --> D[Idempotency]
    D --> E[Route or hold]
    E --> F[Mock retry adapter]
    F --> G[Redacted audit]
```

| Stage | Contract and failure behavior |
|---|---|
| Synthetic batch | Emits one envelope with mode mock-only and fixture events. No runtime environment variables or input secrets. |
| Validate schema | Enforces shape/types, synthetic IDs, IDR, amount bounds, expected mock enum; rejects unknown/missing fields. Rejects non-mock or >200-record envelope as a workflow error. |
| Idempotency | Map of accepted validated IDs and canonical business tuple. Exact replay marked duplicate; changed business payload marked conflict. Validation precedes dedup. Invalid entries do not reserve IDs. |
| Route or hold | Review required for explicit boolean hint or amount >500,000; amount at 500,000 passes. Route decisions are policy simulation not authorization. |
| Mock retry adapter | Only ready records attempted. Success, 1/2 transient failures then success, exhaustion, or permanent failure. Logical offsets 0/30/150 seconds; third attempt final. No sleeping, external HTTP or real mutations. |
| Redacted audit | Final item contains record/status/route/issues/attempts, counts, approval queue and dead-letter queue. Does not propagate amount, approval hint, currency, arbitrary unknown keys, or raw payloads. |

The nodes process one batch envelope and preserve deterministic row order. Branching is inside the nodes' explicit state machine rather than sending to three live destinations. Only the mock adapter represents a downstream operation. Mock outcomes are injected for test coverage and are not eligible to alter the business duplicate fingerprint.

### Input contract

```json
{
  "event_id": "EV-0001",
  "kind": "order",
  "amount_minor": 125000,
  "currency": "IDR",
  "approval_hint": false,
  "mock": "transient1"
}
```

- `event_id`: synthetically formatted EV- followed by 3–8 digits; arbitrary or invalid IDs never echoed.
- `kind`: order or intake; orders require positive integer amount, intakes require zero.
- `amount_minor`: IDR whole rupiah for this demonstration, safe integer 0–1,000,000,000, not floating point or boolean.
- `currency`: IDR. No conversion, charge, payout or payment integration.
- `approval_hint`: required real boolean; strings are invalid.
- `mock`: ok, transient1, transient2, always_transient, permanent.
- Strict known keys only. Input raw fields are dropped at validation; intermediate execution context may still contain original items because of the workflow engine. Do not use real customer data.

### Idempotency and failure semantics

The dedup map is scoped to one batch execution, not durable or cross-worker. Validated IDs are reserved for the rest of the batch regardless of approval outcome, success or DLQ; invalid input may retry corrected. Replays after a terminal failure are suppressed in that batch and visible as duplicates. Re-running the manual workflow intentionally starts fresh with no external effects.

Retry is a logical adapter test, not a production backoff scheduler. Permanent failure goes directly to DLQ; transient failure is attempted up to three times. DLQ contains diagnosis fields and synthetic ID, not enough data to reconstruct or retry an order without a separate trusted source. There are no implicit redrives or approvals.

## Expected report

See [fixture input](fixtures/events.json), [independent expected summary](fixtures/expectations.json), [actual report](fixtures/report.json). Manual expected statuses are compared in order; the code does not derive the expected answers.

| Outcome | Count |
|---|---:|
| Mock success | 5 |
| Invalid schema | 5 |
| Duplicate | 2 |
| Conflict | 1 |
| Approval pending | 3 |
| Dead-letter | 2 |
| Total rows | 18 |
| Total mock attempts | 12 |

**Actual native import + execution verified in n8n 2.50.24**: all seven nodes ran and the entire final report exactly matched the local fixture result. See [runtime receipt](fixtures/native-n8n-result.json) and [verification notes](TEST-EVIDENCE.md).

29 Node.js contract tests cover malformed input, bool/number distinctions, approval boundaries, retry/exhaustion/permanent statuses, valid retry after malformed input, duplicate/conflicting payload, replay after DLQ, strict mode, redaction and graph safety. Test verification scope is recorded in [TEST-EVIDENCE.md](TEST-EVIDENCE.md).

## Production handover design (not implemented or tested)

Before deploying a real workflow, make the following explicit design decisions and obtain client authorization:

1. **Authenticated ingress:** verify signature on raw bytes and timestamp/replay controls; enforce max body size, schema version and rate limit; remove mock fixture controls entirely.
2. **Transactional ledger:** use a durable database with unique constraint on tenant + event ID and fingerprint of canonical business payload. Insert/compare atomically to avoid races across workers. States: received, approval_pending, processing, succeeded, retry_scheduled, dead_letter. Implement leases and version checks for state transitions. Never rely on process memory.
3. **Approval:** store request + policy version and actual approver identity and timestamp; verify authorization and distinct duties. No arbitrary approval from inbound customer fields. Promotion to processing requires validated permission.
4. **Downstream uncertainty:** pass idempotency key to adapter when supported; commit outbox in the same transaction as accepted state. On transport timeout or partial response, reconcile before retry because the operation may already have succeeded. Use bounded provider-aware retry with jitter, classify permanent errors, and preserve safe reason codes.
5. **Durable DLQ:** record minimal event reference, reason, attempts and replay eligibility; protected source storage with retention policy. Manual redrive requires permission and explicit transition; never clone or silently bypass idempotency.
6. **Audit:** segregate raw input and redacted evidence, role-based access, retention and deletion policy, no personal/payment data in logs, protected credential store, revocable least-privilege service credentials. Explicitly set execution data saving and validate deployment data retention.
7. **Integration testing:** exercise live schema rejection, transaction/concurrency, process restart, partial delivery, authentication, expiration, network failure, alert and redrive against a client-approved sandbox. These tests are separate from this local contract evidence.

Credential placeholders: none are included in imported JSON because mock operation does not require them. Any future approved connector should use n8n's credential manager with an owner-supplied least-privilege sandbox credential; never paste a token into Code node or Git. Do not publish an active webhook or connect payments as part of this release.

MIT license covers this original workflow JSON, fixture and project code, not the separate n8n runtime or its dependencies. n8n runtime licensing remains governed by its publisher.
