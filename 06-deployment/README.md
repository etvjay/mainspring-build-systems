# 6. Deployment

What is running, how each claim was checked, and the two operational rules a fresh operator gets wrong. The
deployment is small on purpose: one static site, one service process, one Postgres, one chain.

## What is running

| Layer | Where | Version / identity |
| --- | --- | --- |
| Console | GitHub Pages, `https://etvjay.github.io/mainspring/` | asset `index-BAPbb2Fb.js`, sha256 `08aa3322ed0978db6dd59ec33d14f251dd7b2301aa2beef90c37fe211f8ea089`, built from `fix/console-wallet@a856f9a` |
| API | `https://mainspring.64-177-224-185.sslip.io` | Docker Compose: API image + Postgres 16, behind the owner's existing Caddy |
| Registry | Arc testnet 5042002 | `0xe061688ea455d9b13801f7b52b99407d9514ad62`, Sourcify `exact_match` |
| Code | `github.com/etvjay/mainspring` | `main@10297c9`; deployed branch `fix/console-wallet@a856f9a`; branch tip `1b5f029` adds bounded backfill and writeback retry |
| Harness | branch `eval-harness` | `eval/`; reports in [`data/`](../data/) |

The console is a static build that reads `runtime-config.json` at run time, so the same artifact can point at
any API without a rebuild. That is why the bundle hash, not the repository head, is the identifier of record:
the served HTML names the asset, and the asset's sha256 was reproduced by two independent machines from
`a856f9a`.

## What was verified

Read at 2026-12-09T19:05Z. Raw values in [`data/deployment.json`](../data/deployment.json).

| Check | Command | Result |
| --- | --- | --- |
| Console asset identity | `curl -sL <site> \| grep assets/index-` then sha256 of the file | `index-BAPbb2Fb.js`, `08aa3322…a089`, 395,086 B |
| API liveness and chain | `curl -s <api>/health` | `ok: true`, chain 5042002, registry matches, subscriber running, 0 errors, `lastArcBlock 76470295` |
| Receipts endpoint exists | `curl -s <api>/api/receipts` | endpoint responds; `count`/`written` present (see the caveat below) |
| Cycle landed | `cast call` on `stages(0x6e0f1cc2…,0)` | state `4` (SETTLED), amount `100000`, evidenceHash `0x1a93b199…`, expiry `1800729483` (seconds) |
| Cycle transactions | `cast receipt <tx> status` | register, attest and withdraw all `true` |
| Contract constants | `cast call` for typehash, dispute tail, term cap, domain separator | all equal the shared package |

Caveat, stated rather than smoothed: `/api/receipts` returned `count: 0, written: 0` at that read, while the
deployment handoff recorded `count: 61, written: 59` before a restart. The service answers and is healthy; the
index it answers from is currently empty. A public deployment whose history disappears on restart is a
property of this deployment, not a claim this repository should bury.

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

## What this deployment is not

- **Not a platform.** One VPS, one process, one database. No autoscaling, no failover, and no verified backup
  or restore drill. A restart loses the in-memory/JSON view of receipts; the chain is the durable record.
- **Not mainnet.** Arc testnet 5042002. Mainnet chain 5042 is not deployed, and nothing here should be read as
  a mainnet claim.
- **Not fully exercised against itself.** The E1 acceptance run drove an API launched from the same commit on
  the builder's machine, not the hosted API; the hosted instance's index was empty at the read. The console,
  the chain and the code paths are verified; the hosted API's end-to-end evidence upload is not.
- **Not a security boundary for funds.** The service holds no Arc key and cannot move escrow. It holds the
  Walrus writer key (storage and Sui gas), which is the only secret in the image-adjacent path.

## Cost

The deploy kit's own estimate is $5–15/month for a 2 GB VPS plus a domain, with Walrus and Sui costs separate:
one receipt is ~0.0183 WAL + ~0.0002 SUI, and a 53-epoch evidence blob is ~194M WAL units (about 0.194 WAL).
Actual VPS spend is the owner's, not measured here.
