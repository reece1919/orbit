// Runtime adapter candidate; no credentials, scheduling or writes.
// Inject a token provider for a specifically authorized read-only identity.
const validId=/^[A-Za-z0-9_-]{10,200}$/;
const validVersion=/^[0-9]{1,30}$/;
const docMime='application/vnd.google-apps.document';
const maxBytes=4*1024*1024;
async function readJSON(response){
 if(!response.ok) throw Error('Google read failed: HTTP '+response.status);
 const len=Number(response.headers.get('content-length')??0);
 if(len>maxBytes||!response.body)throw Error('Google response unavailable or oversized');
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let bytes=0,out='';
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   bytes+=value.byteLength;if(bytes>maxBytes)throw Error('Google response oversized');
   out+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(out+decoder.decode());
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export function createReadOnlyDocsReader({allowedDocumentIds,getAccessToken,fetchImpl=fetch,allowAcceptedPreview=false}){
 const allowed=new Set(allowedDocumentIds);
 if([...allowed].some(id=>typeof id!=='string'||!validId.test(id)))throw Error('invalid document allowlist');
 if(typeof getAccessToken!=='function')throw Error('token provider required');
 return async function readDocument(id){
  if(typeof id!=='string'||!validId.test(id)||!allowed.has(id))throw Error('document outside allowlist');
  const token=await getAccessToken();
  if(typeof token!=='string'||!token||/[\r\n]/.test(token))throw Error('invalid access token');
  const get=async url=>readJSON(await fetchImpl(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)}));
  const meta=async()=>{
   const m=await get('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,version,mimeType,trashed');
   if(m.id!==id||m.mimeType!==docMime||m.trashed!==false||typeof m.version!=='string'||!validVersion.test(m.version))throw Error('invalid Drive metadata');
   return m.version;
  };
  const before=await meta();
  const mode=allowAcceptedPreview?'PREVIEW_WITHOUT_SUGGESTIONS':'SUGGESTIONS_INLINE';
  const d=await get('https://docs.googleapis.com/v1/documents/'+id+'?includeTabsContent=true&suggestionsViewMode='+mode);
  if(d.documentId!==id||d.suggestionsViewMode!==mode||!Array.isArray(d.tabs)||d.tabs.length!==1||d.tabs[0].childTabs?.length||!d.tabs[0].documentTab)throw Error('unsupported Docs response or suggestions view');
  const after=await meta();
  if(before!==after)throw Error('Drive version changed during read');
  const {documentTab,tabProperties}=d.tabs[0];
  return {documentId:d.documentId,title:d.title,suggestionsViewMode:mode,tabs:[{...documentTab,parentTabId:tabProperties?.parentTabId??null}],syncObservation:{kind:'drive_version',version:after}};
 };
}
