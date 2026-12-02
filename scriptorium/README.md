# The Scriptorium — private Driftbound wiki
This isolated reader is a proposed addition to the existing Grimoire Home website. The public source contains only application code, never worldbuilding records, private document IDs, credentials, or owner identifiers.

## Source of truth
Google Docs are the editable working library. World Anvil remains authoritative for established canon until the owner explicitly approves cutover. The database contains a read-only, derived recovery snapshot and relationship index, not an independently editable copy. The reader labels the snapshot and directs edits to the corresponding Google Doc.

## Access and behavior
- Reuse the existing ORBITAuth session and pinned Supabase SDK. AAL2 verification is enforced in the database as well as the UI.
- The client has SELECT-only access to owner-scoped entries and links. The server/admin is the only writer. Anonymous access and other accounts are denied.
- Browser rendering uses DOM text nodes and a restricted BBCode token set; no raw HTML or external image execution.
- Stable World Anvil IDs determine routes and references. Relationships are classified as explicit mentions or structured references. Suggestions must never be silently treated as canonical.
- Article titles and registered aliases are searchable. Category guides, backlinks, source evidence, draft/WIP flags, original IDs and Google Docs edit links are displayed.
- No wiki body or relationship data is written to browser storage or source control.

## Index refresh contract
Initial indexing was performed from the verified migration manifest, category records and recovered article records. Reconcile source IDs and Drive document IDs before importing; validate category parent IDs; verify source timestamps; only then update the derived cache. Resolve explicit mention tokens and structured source reference IDs against the owner-scoped registry. Keep unresolved explicit references visible; do not infer facts. Preserve all original source files. A future refresh must replace stale extracted edges transactionally without deleting user-approved relationships, and guard against stale document revisions. Live Google Docs synchronization, content search beyond titles/aliases, artwork rendering, automatic suggested links and semantic continuity checks are not implemented yet. Google Docs connector access in ChatGPT is not automatically a website OAuth grant. Do not reuse the Calendar-only authorization for Drive.

## Verification and release
The initial schema was applied separately to the existing database. Do not run schema.sql again on a database with these tables. The SQL role checks passed: anonymous SELECT denied, owner AAL1 zero rows, other AAL2 zero rows, owner AAL2 full read with UPDATE denied. No new Scriptorium security advisor findings.
Run `node --experimental-default-type=module scriptorium/wiki-core.test.mjs` with a current Node version. Review the feature branch before merging. Existing GitHub Pages publication may follow a merge to main; confirm before merging. After deployment, sign in with the existing account, complete MFA via Grimoire Home, open a category, open a known article, click an inline link and backlink, verify the edit link, then sign out and check that cached private content is cleared. Also check a mobile viewport. Until that acceptance test, the browser integration is not verified.
