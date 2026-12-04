// Candidate parameterized SQL adapter. Inject a scoped, authenticated SQL client.
// No connection strings, credentials, role elevation, network or publication here.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const queries=Object.freeze({
 head:'select generation::text as generation from public.scriptorium_working_heads where owner_id=$1::uuid and source_id=$2::uuid',
 stage:'select scriptorium_sync_private.stage_candidate($1::uuid,$2::uuid,$3::text,$4::text,$5::jsonb,$6::bigint) as result'
});
export function createPostgresStore({ownerId,query}){
 if(!uuid.test(ownerId??'')||typeof query!=='function')throw Error('invalid scoped store configuration');
 return {
  async head(sourceId){
   if(!uuid.test(sourceId??''))throw Error('invalid source identity');
   const rows=await query(queries.head,[ownerId,sourceId]);
   if(!Array.isArray(rows)||rows.length>1)throw Error('invalid head result');
   if(!rows.length)return null;
   const g=Number(rows[0].generation);
   if(!Number.isSafeInteger(g)||g<1)throw Error('invalid generation');
   return {generation:g};
  },
  async stage(p,expected){
   if(p?.status!=='ready'||!uuid.test(p.source_id??'')||!Number.isSafeInteger(expected)||expected<0||!Array.isArray(p.blocks)||typeof p.revision!=='string')return {status:'blocked'};
   const rows=await query(queries.stage,[ownerId,p.source_id,p.document_id,p.revision,JSON.stringify(p.blocks),expected]);
   const result=rows?.[0]?.result;
   if(!Array.isArray(rows)||rows.length!==1||!['blocked','identity_conflict','stale_generation','revision_conflict','unchanged','baseline_staged','review_required'].includes(result?.status))throw Error('invalid stage receipt');
   return result;
  }
 }
}
