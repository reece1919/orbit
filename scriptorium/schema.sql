-- Scriptorium derived wiki index. Google Docs remain editable sources; no canon cutover.
-- No source lore or account identifiers are contained in this migration.
begin;
create table public.scriptorium_entries (
  owner_id uuid not null references auth.users(id),
  source_id uuid not null,
  entry_type text not null check (entry_type in ('article','category')),
  title text not null check (length(title)>0),
  parent_id uuid,
  drive_document_id text not null,
  drive_folder_id text not null,
  recovery_document_id text not null,
  source_visibility text,
  is_draft boolean,
  is_wip boolean,
  source_updated text,
  aliases text[] not null default '{}',
  body_bbcode text,
  extra_sections jsonb not null default '{}'::jsonb check(jsonb_typeof(extra_sections)='object'),
  source_indexed_at timestamptz,
  primary key(owner_id,source_id),
  unique(owner_id,drive_document_id),
  foreign key(owner_id,parent_id) references public.scriptorium_entries(owner_id,source_id) deferrable initially deferred
);
create table public.scriptorium_links (
  owner_id uuid not null,
  source_id uuid not null,
  target_id uuid,
  target_ref text not null,
  evidence_kind text not null check(evidence_kind in ('explicit_mention','structured_reference','suggested')),
  source_field text not null,
  label text not null default '',
  primary key(owner_id,source_id,target_ref,evidence_kind,source_field,label),
  foreign key(owner_id,source_id) references public.scriptorium_entries(owner_id,source_id),
  foreign key(owner_id,target_id) references public.scriptorium_entries(owner_id,source_id),
  check(target_id is null or target_id::text=target_ref)
);
create index scriptorium_entries_parent_idx on public.scriptorium_entries(owner_id,parent_id);
create index scriptorium_entries_title_idx on public.scriptorium_entries(owner_id,lower(title));
create index scriptorium_links_target_idx on public.scriptorium_links(owner_id,target_id);
alter table public.scriptorium_entries enable row level security;
alter table public.scriptorium_links enable row level security;
revoke all on public.scriptorium_entries,public.scriptorium_links from public,anon,authenticated;
grant select on public.scriptorium_entries,public.scriptorium_links to authenticated;
grant select,insert,update,delete on public.scriptorium_entries,public.scriptorium_links to service_role;
create policy scriptorium_entries_read_verified_owner on public.scriptorium_entries for select to authenticated using ((select auth.uid())=owner_id and (select auth.jwt()->>'aal')='aal2');
create policy scriptorium_links_read_verified_owner on public.scriptorium_links for select to authenticated using ((select auth.uid())=owner_id and (select auth.jwt()->>'aal')='aal2');
comment on table public.scriptorium_entries is 'Derived private Driftbound index. Google Docs are editable working sources; cached recovery text is not an independent canon authority. AAL2 owner read; server/admin writes.';
comment on table public.scriptorium_links is 'Private provenance-bearing relationships; target_id null is unresolved, suggested edges are not established canon.';
commit;