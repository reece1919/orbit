// Synthetic CI integration only. psql uses disposable localhost PostgreSQL.
// The real Google API and real credentials are deliberately never contacted.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createReadOnlyDocsReader} from './docs-sync-google-reader.mjs';
import {projectDocument} from './docs-sync-core.mjs';
import {stageCandidate} from './docs-sync-worker.mjs';
import {createPostgresStore,queries} from './docs-sync-postgres-store.mjs';
const owner='11111111-1111-4111-8111-111111111111',source='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='SyntheticDocA';
const mapping={source_id:source,drive_document_id:id,entry_type:'article',title:'Synthetic'};
assert.equal(process.env.PGHOST,'127.0.0.1');
assert.equal(process.env.PGDATABASE,'synthetic_sync');
function psql(sql,args=[]){
 const vars=args.flatMap((v,i)=>['-v','p'+(i+1)+'='+String(v)]);
 const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1',...vars],{input:sql,encoding:'utf8',timeout:10000,maxBuffer:1024*1024});
 if(r.status!==0)throw Error('Synthetic PostgreSQL query failed');
 return r.stdout.trim();
}
async function query(sql,params){
 if(!Object.values(queries).includes(sql))throw Error('Unexpected query');
 const bound=sql.replace(/\$(\d+)/g,(_,n)=>":'p"+n+"'");
 return JSON.parse(psql('set role scriptorium_sync_writer;\nselect coalesce(json_agg(q),\'[]\'::json)::text from ('+bound+') q;\n',params));
}
let version='10',bodyText='Accepted synthetic article',calls=0,mode='PREVIEW_WITHOUT_SUGGESTIONS',changeDuringRead=false,failRead=false;
const p=(text,style='NORMAL_TEXT')=>({paragraph:{paragraphStyle:{namedStyleType:style},elements:[{textRun:{content:text+'\n'}}]}});
function doc(){
 const content=[{sectionBreak:{}},p('Synthetic','TITLE'),p('World Anvil ID: '+source),p('Source category: Synthetic'),p('Original visibility: private'),p('Source updated: unknown'),p('Source: synthetic'),p('Recovery record: synthetic'),p(''),p(bodyText)];
 return {documentId:id,title:'Synthetic',suggestionsViewMode:mode,tabs:[{tabProperties:{tabId:'t1'},documentTab:{body:{content}}}]};
}
const readDocument=createReadOnlyDocsReader({allowedDocumentIds:[id],allowAcceptedPreview:true,getAccessToken:async()=>'synthetic-token',fetchImpl:async(url,opts)=>{
 calls++;assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
 if(failRead)return new Response('{}',{status:403});
 if(url.startsWith('https://www.googleapis.com/drive/v3/files/'))return Response.json({id,version,mimeType:'application/vnd.google-apps.document',trashed:false});
 assert.ok(url.includes('suggestionsViewMode=PREVIEW_WITHOUT_SUGGESTIONS'));
 const d=doc();if(changeDuringRead)version=String(Number(version)+1);return Response.json(d);
}});
const store=createPostgresStore({ownerId:owner,query});
const run=()=>stageCandidate(mapping,{store,readDocument,projectDocument});
const original=await store.head(source);
assert.equal(original.generation,3);
const a=await run();assert.equal(a.status,'review_required');assert.equal(a.version,3);
assert.equal(calls,6);
assert.equal((await store.head(source)).generation,4);
assert.equal((await run()).status,'unchanged');
assert.equal((await store.head(source)).generation,4);
version='11';assert.equal((await run()).status,'unchanged');
assert.equal((await store.head(source)).generation,5);
bodyText='New accepted synthetic article';version='12';
assert.equal((await run()).status,'review_required');
assert.equal((await store.head(source)).generation,6);
const stale=await store.stage(projectDocument(mapping,await readDocument(id)),5);assert.equal(stale.status,'stale_generation');
mode='SUGGESTIONS_INLINE';assert.equal((await run()).status,'read_failed');
mode='PREVIEW_WITHOUT_SUGGESTIONS';changeDuringRead=true;assert.equal((await run()).status,'read_failed');
changeDuringRead=false;failRead=true;assert.equal((await run()).status,'read_failed');
assert.equal((await store.head(source)).generation,6);
assert.equal(psql("select count(*) from public.scriptorium_working_versions;"),'4');
assert.equal(psql("select count(*) from public.scriptorium_entries where body_bbcode is not null;"),'0');
assert.equal(psql("select count(*) from public.scriptorium_links;"),'0');
console.log('End-to-end mocked Google / actual disposable PostgreSQL integration passed');
