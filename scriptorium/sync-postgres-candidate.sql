-- Candidate only. Apply to disposable PostgreSQL first. No real identities/data.
-- Production requires separate approval and a reviewed migration.
begin;
create role scriptorium_sync_writer nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema scriptorium_sync_private;
revoke all on schema scriptorium_sync_private from public, anon, authenticated, service_role;
grant usage on schema scriptorium_sync_private to scriptorium_sync_writer;

-- Admin-provisioned allowlist. No worker mutation of mappings or source entries.
create table scriptorium_sync_private.mappings (
  owner_id uuid not null,
  source_id uuid not null,
  document_id text not null check (document_id ~ '^[A-Za-z0-9_-]{10,200}$'),
  title text not null check (length(title)>0),
  primary key(owner_id,source_id),
  unique(owner_id,document_id),
  unique(owner_id,source_id,document_id),
  foreign key(owner_id,source_id) references public.scriptorium_entries(owner_id,source_id)
);
alter table scriptorium_sync_private.mappings enable row level security;
revoke all on scriptorium_sync_private.mappings from public,anon,authenticated,service_role;
grant select on scriptorium_sync_private.mappings to scriptorium_sync_writer;
create policy mapping_worker_read on scriptorium_sync_private.mappings for select to scriptorium_sync_writer using (true);

create table public.scriptorium_working_versions (
  owner_id uuid not null,
  source_id uuid not null,
  document_id text not null,
  version bigint not null check(version>0),
  format_version integer not null check(format_version=1),
  source_revision text not null check(length(source_revision) between 1 and 500),
  digest text not null check(digest ~ '^[0-9a-f]{64}$'),
  blocks jsonb not null check(jsonb_typeof(blocks)='array' and octet_length(blocks::text)<=2000000),
  staged_at timestamptz not null default now(),
  primary key(owner_id,source_id,version),
  foreign key(owner_id,source_id,document_id) references scriptorium_sync_private.mappings(owner_id,source_id,document_id),
  check (jsonb_array_length(blocks)>0)
);
create table public.scriptorium_working_heads (
  owner_id uuid not null,
  source_id uuid not null,
  generation bigint not null check(generation>0),
  version bigint not null check(version>0),
  observed_revision text not null check(length(observed_revision) between 1 and 500),
  primary key(owner_id,source_id),
  foreign key(owner_id,source_id,version) references public.scriptorium_working_versions(owner_id,source_id,version)
);
alter table public.scriptorium_working_versions enable row level security;
alter table public.scriptorium_working_heads enable row level security;
revoke all on public.scriptorium_working_versions,public.scriptorium_working_heads from public,anon,authenticated,service_role;
grant select on public.scriptorium_working_versions,public.scriptorium_working_heads to authenticated;
grant select,insert on public.scriptorium_working_versions,public.scriptorium_working_heads to scriptorium_sync_writer;
grant update(generation,version,observed_revision) on public.scriptorium_working_heads to scriptorium_sync_writer;
create policy versions_owner_read on public.scriptorium_working_versions for select to authenticated using ((select auth.uid())=owner_id and (select auth.jwt()->>'aal')='aal2');
create policy heads_owner_read on public.scriptorium_working_heads for select to authenticated using ((select auth.uid())=owner_id and (select auth.jwt()->>'aal')='aal2');
create policy versions_writer_read on public.scriptorium_working_versions for select to scriptorium_sync_writer using (true);
create policy versions_writer_append on public.scriptorium_working_versions for insert to scriptorium_sync_writer with check (true);
create policy heads_writer_read on public.scriptorium_working_heads for select to scriptorium_sync_writer using (true);
create policy heads_writer_insert on public.scriptorium_working_heads for insert to scriptorium_sync_writer with check (true);
create policy heads_writer_update on public.scriptorium_working_heads for update to scriptorium_sync_writer using (true) with check (true);

-- Invoker function, private schema, no public or browser EXECUTE grant.
-- Caller must use the scoped worker role; this is not a publication function.
create function scriptorium_sync_private.stage_candidate(
 p_owner uuid,p_source uuid,p_document text,p_revision text,p_blocks jsonb,p_expected bigint
) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare h public.scriptorium_working_heads%rowtype; old_digest text; new_digest text; next_version bigint;
begin
 if p_owner is null or p_source is null or p_document is null or p_revision is null or length(p_revision) not between 1 and 500
    or p_blocks is null or jsonb_typeof(p_blocks)<>'array' or octet_length(p_blocks::text)>2000000 or p_expected is null or p_expected<0 then
   return jsonb_build_object('status','blocked');
 end if;
 if jsonb_array_length(p_blocks)=0 then return jsonb_build_object('status','blocked'); end if;
 if not exists(select 1 from scriptorium_sync_private.mappings where owner_id=p_owner and source_id=p_source and document_id=p_document) then
   return jsonb_build_object('status','identity_conflict');
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text||':'||p_source::text,0));
 select * into h from public.scriptorium_working_heads where owner_id=p_owner and source_id=p_source;
 if coalesce(h.generation,0)<>p_expected then return jsonb_build_object('status','stale_generation'); end if;
 new_digest:=encode(sha256(convert_to('1:'||p_blocks::text,'UTF8')),'hex');
 select digest into old_digest from public.scriptorium_working_versions where owner_id=p_owner and source_id=p_source and version=h.version;
 if h.observed_revision=p_revision and old_digest<>new_digest then return jsonb_build_object('status','revision_conflict'); end if;
 if old_digest=new_digest then
   if h.observed_revision<>p_revision then
     update public.scriptorium_working_heads set observed_revision=p_revision,generation=generation+1 where owner_id=p_owner and source_id=p_source;
   end if;
   return jsonb_build_object('status','unchanged','version',h.version);
 end if;
 next_version:=coalesce(h.version,0)+1;
 insert into public.scriptorium_working_versions(owner_id,source_id,document_id,version,format_version,source_revision,digest,blocks)
 values(p_owner,p_source,p_document,next_version,1,p_revision,new_digest,p_blocks);
 insert into public.scriptorium_working_heads(owner_id,source_id,generation,version,observed_revision)
 values(p_owner,p_source,p_expected+1,next_version,p_revision)
 on conflict(owner_id,source_id) do update set generation=excluded.generation,version=excluded.version,observed_revision=excluded.observed_revision;
 return jsonb_build_object('status',case when h.version is null then 'baseline_staged' else 'review_required' end,'version',next_version);
end $$;
revoke all on function scriptorium_sync_private.stage_candidate(uuid,uuid,text,text,jsonb,bigint) from public,anon,authenticated,service_role;
grant execute on function scriptorium_sync_private.stage_candidate(uuid,uuid,text,text,jsonb,bigint) to scriptorium_sync_writer;
commit;
