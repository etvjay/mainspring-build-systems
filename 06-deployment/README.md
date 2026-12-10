# 6. Deployment

What is running, how each claim was checked, and the two operational rules a fresh operator gets wrong. The
deployment is small on purpose: one static site, one service process, one Postgres, one chain.

## What is running

| Layer | Where | Version / identity |
| --- | --- | --- |
| Console | GitHub Pages, `https://etvjay.github.io/mainspring/` | asset `index-C5gOuold.js`, sha256 `60bb58d521e16501345f9a1390a51d022960f42697cd6e638cd9f3cbf9d3e716`, built from `main@f8a2a0b` with the four `VITE_*` values recorded in `docs/DEPLOY.md` |
| API | `https://mainspring.64-177-224-185.sslip.io` | Docker Compose: API image + Postgres 16, behind the owner's existing Caddy |
| Registry | Arc testnet 5042002 | `0xe061688ea455d9b13801f7b52b99407d9514ad62`, Sourcify `exact_match` |
| Code | `github.com/etvjay/mainspring` | `main@f8a2a0b`; the deployed branch `fix/console-wallet@a856f9a` is merged into it via `915b338`, plus the audit nits at `446dea8` |
| Harness | branch `eval-harness` | `eval/`; reports in [`data/`](../data/) |

The console is a static build that reads `runtime-config.json` at run time, so the same artifact can point at
any API without a rebuild. That is why the bundle hash, not the repository head, is the identifier of record:
the served HTML names the asset, and the asset's sha256 was reproduced from a clean clone at `446dea8` using
the four `VITE_*` values recorded in `docs/DEPLOY.md`.

## What was verified

Read at 2026-12-09T19:05Z. Raw values in [`data/deployment.json`](../data/deployment.json).

| Check | Command | Result |
| --- | --- | --- |
| Console asset identity | `curl -sL <site> \| grep assets/index-` then sha256 of the file | `index-C5gOuold.js`, `60bb58d5…e716`, 395,384 B |
| API liveness and chain | `curl -s <api>/health` | `ok: true`, chain 5042002, registry matches, subscriber running, 0 errors, `lastArcBlock 76470295` |
| Receipts index | `curl -s <api>/api/receipts` | `count: 79, written: 79` at the 2026-12-10 read; 76/76 at the final harness run |
| Cycle landed | `cast call` on `stages(0x6e0f1cc2…,0)` | state `4` (SETTLED), amount `100000`, evidenceHash `0x1a93b199…`, expiry `1800729483` (seconds) |
| Cycle transactions | `cast receipt <tx> status` | register, attest and withdraw all `true` |
| Contract constants | `cast call` for typehash, dispute tail, term cap, domain separator | all equal the shared package |

One data defect is visible in the same index. Stopped on `0x7c29844b…`, the API returns `blobId: null`,
`endEpoch: null` and `evidenceExpiresAt: 1801390298642` (milliseconds) because that agreement was migrated
from the retired sandbox without its evidence metadata; the chain holds `evidenceExpiresAt 1801390298` in
seconds. Fresh agreements are correct — the final run's `0x3d9574…` returns blob
`18gBrMvZ…FXhI` at HTTP 200, 661 bytes, with a matching commitment. This is the defect behind P3/P4, and it
is a data migration gap, not a storage or Seal failure.

## Two operational rules that are not obvious

Both come from failures observed on the live instance, and both are in `docs/DEPLOY.md` in the product repo.

1. **Restart the API after funding the writer.** The Walrus client discovers WAL coins per upload and caches
   its view of them. A process that has been up for hours can hold coin ids that were split or spent, and then
   fails inside `0x2::balance::split` even though the writer holds 50× the required balance. Observed:
   `POST /api/evidence/upload` 500 while the writer held 1.01 WAL across three coin objects; the same code in a
   fresh process wrote the identical blob. The store and subscriber cursors survive; restart is a fix.
2. **Take the WAL coin type from a coin object.** A mistyped coin-type suffix reports a zero balance for a
   funded address, which sends an operator hunting a funding problem that does not exist. Read the type from
   the coin object (`0x8270…48810a::wal::WAL` on testnet), not from a snippet.

Two smaller ones: keep SSE unbuffered and read-timeout-free in the proxy (`flush_interval -1` on `/api/events`)
or the live feed silently stops; and failed receipt writebacks are now retried on start and every 60 s, so a
queue that cannot drain shows as `pendingWritebacks` in `/health` instead of a silent gap.

The host is the owner's VPS behind their Caddy, with a guard timer that restores the site block if another
deploy wipes the Caddyfile. That is the owner's operational arrangement, not part of the repository's deploy
kit.

## Reliability, as built

- **Bounded, resumable backfill.** The Arc subscriber walks block windows with 429-aware backoff and persists
  its cursor per window. A replay from the registry deployment block reached `caughtUp: true` in 23.2 s,
  applying 76 events over 101 agreements, 0 throttled, 0 errors.
- **Rebuild from events.** Agreements are reconstructed from `AgreementRegistered` rather than only updated
  when already known, so a fresh index can be rebuilt from the chain.
- **Writeback retry.** Receipts without a writeback retry on start and every 60 s, idempotent on the eventId;
  `/health` exposes `pendingWritebacks` and `writebackRetries`. 76/76 receipts carried writebacks at the final
  run.

## What this deployment is not

- **Not a platform.** One VPS, one process, one database. No autoscaling, no failover, and no verified backup
  or restore drill. A restart loses the in-memory/JSON view of receipts; the chain is the durable record.
- **Not mainnet.** Arc testnet 5042002. Mainnet chain 5042 is not deployed, and nothing here should be read as
  a mainnet claim.
- **Not stood up cold by any check.** The harness scores the hosted pair, and R1 reproduces the console bundle
  from source, but nothing deploys the compose stack from scratch and runs the cycle against it. A wrong
  package id and a stale image tag survived in production for an hour with every code check green; that is
  the gap this criterion would close, and it is future work (shape in
  [02](../02-evaluation-system/README.md#the-gap-that-remains-no-cold-stack-criterion)).
- **Not a security boundary for funds.** The service holds no Arc key and cannot move escrow. It holds the
  Walrus writer key (storage and Sui gas), which is the only secret in the image-adjacent path.

## Cost

The deploy kit's own estimate is $5–15/month for a 2 GB VPS plus a domain, with Walrus and Sui costs separate:
one receipt is ~0.0183 WAL + ~0.0002 SUI, and a 53-epoch evidence blob is ~194M WAL units (about 0.194 WAL).
Actual VPS spend is the owner's, not measured here.
