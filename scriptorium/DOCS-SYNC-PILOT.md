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
