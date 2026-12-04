# Scriptorium v0.4 — Docs synchronization pilot

## Current status
Read-only projection and change classification, not an automated sync or a deployed feature. The existing recovered World Anvil cache and reference graph remain untouched. Google Docs are the working library; World Anvil remains canonical until explicitly approved cutover.

The private database has 205 unique article-document mappings and 46 unique category-guide mappings, with no missing document IDs. The pilot is article-only: category guides combine original descriptions with generated navigation and need their own extraction contract.

The converter requires the existing document/source identity, title, revision, a single tab, recognizable migration header and nonempty content. It retains ordered paragraph text, heading styles, basic run emphasis and inert link data in a separate structured projection. Pending suggestions, ambiguous suggestions modes, tables, native list structures, inline objects, additional tabs and unsupported structures block the pilot rather than silently discarding content. Other visual formatting is not reproduced. The migration metadata header is excluded; the original source record remains authoritative for status, visibility and category. No private fixture, document IDs, lore, or credentials may be committed.

Run: node scriptorium/docs-sync-core.test.mjs

19 synthetic assertions passed. Four actual mapped working articles were read with the existing authenticated Docs connector, projected successfully and classified unchanged when the same document payload was projected twice. These are feasibility checks, not proof of full-library fidelity. No source or cache writes.

## Proposed next increment
1. Read-only inventory of all mapped articles and classify supported/blocked structures. Build a private baseline per source ID: document ID, observed revision, canonical content digest and projection schema version. Baseline is not approval to replace recovered text. Revisions are opaque; never sort them or use them as long-term content hashes.
2. Reuse existing infrastructure for a deterministic worker. ChatGPT connector OAuth is not a portable runtime credential; Calendar consent is not Docs consent. Choose an owner-authorized, read-only Google Docs access path limited to the mapped library wherever possible. Prefer an explicit allowlist and short-lived tokens; no broad service-role token in browser, public repository, or Google Apps Script. No new paid service required as a design goal, not a verified runtime guarantee.
3. Stage a separate private projection with provenance, previous version, digest and review state. Do not mutate recovered BBCode or original relationships. Resolve link destinations against the private mapping; do not treat arbitrary URL strings as active links. Mark working text separately from established canon.
4. On each run, compare document metadata and content digests, fetch only changed docs after baseline, and use bounded batches. Re-read revision/content before committing; reject identity conflicts, stale writes, pending suggestions and unsupported content. Store checkpoints and error counts without logging lore. Design idempotent transactional writes, concurrency guard, rollback, and access policy using existing owner-only AAL2 read constraints. No browser write permissions.
5. Test changes, no-op runs, interrupted batches, concurrent edits, unauthorized reads/writes, stale revisions, malformed content, and private link resolution using synthetic fixtures. Test real library data in isolated staging only after approval. Verify visual rendering, search and reference semantics.
6. Obtain explicit approval for any production schema, runtime credentials, write endpoint, scheduled worker, or display of working projections. Do not install a schedule until the supported runtime and permissions are verified.

A safe first release should be review-only: changes appear as working draft projections, never automatic canon changes. The original recovered snapshot is the rollback source. Current article reader and v0.3 search stay unchanged throughout this pilot.


## December 4 continued audit and isolated storage checkpoint
All 205 working article documents were retrieved in stable source-ID order and passed the existing projection converter; no blocked article or unresolved read failure remained. Batches were limited to eight reads because of connector execution limits. Two batches had transient failures (4 and 7 reads respectively), both cleared on sequential retry. The 46 category guides remain outside the article contract. This checks structural compatibility, not complete visual parity or a point-in-time snapshot; the actual per-document baseline digests have not been persisted.

Added an in-memory Node SQLite reference store and guarded orchestration adapter. Run:
- `node scriptorium/docs-sync-store.test.mjs`
- `node scriptorium/docs-sync-worker.test.mjs`

22 storage and 12 orchestration assertions passed locally under Node 22.16.0 against synthetic data, plus the earlier 19 projection assertions. Exact committed file blobs were checked against the tested local files. The version store uses SHA-256 content digests, unique source/document mappings, immutable appended versions by convention, transaction rollback, and generation compare-and-swap. The orchestration prototype re-reads and compares source revision/content immediately before staging; this detects observed concurrent edits but cannot provide atomicity across Docs and a database. It uses injected adapters and does not have live runtime credentials. No persisted baseline, production projection, owner authorization, RLS acceptance, schedule, or wiki publishing is implemented. SQLite is a disposable reference test backend, not a proposed additional production database.

Next approval gate: design and verify a narrowly scoped runtime identity for read-only access to the existing working library, and an isolated PostgreSQL/Supabase-compatible version store with owner-only AAL2 read access and a restricted writer. Preserve the existing source and graph. Run synthetic and owner-authorized isolated integration tests, then obtain production migration/deployment approval. Do not use the ChatGPT connector or Calendar OAuth token as a worker credential. No private IDs, lore or secrets in repository.
