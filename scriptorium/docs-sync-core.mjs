// Pure, read-only Google Docs projection pilot. Never writes source or cache.
// No document contents, IDs, credentials or tokens belong in this repository.
const sourceId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const docId=/^[A-Za-z0-9_-]{10,200}$/;
const headerPrefixes=["Source category: ","Original visibility: ","Source updated: ","Source: ","Recovery record: "];
const styleNames=new Set(["NORMAL_TEXT","TITLE","SUBTITLE","HEADING_1","HEADING_2","HEADING_3","HEADING_4","HEADING_5","HEADING_6"]);
function rawText(p){return (p?.elements??[]).map(e=>e.textRun?.content??"").join("")}
function reject(reason){return {status:"blocked",reason}}
function hasSuggestion(node){return Object.keys(node??{}).some(k=>k.startsWith("suggested")&&node[k]&&Object.keys(node[k]).length>0)}
function containsSuggestion(node){return !!node&&typeof node==="object"&&(hasSuggestion(node)||Object.values(node).some(containsSuggestion))}
function run(e){
 if(!e.textRun||hasSuggestion(e)||hasSuggestion(e.textRun))throw Error("unsupported inline object or suggestion");
 const r=e.textRun,s=r.textStyle??{},link=s.link??null;
 if(link&&(!link.url||Object.keys(link).some(k=>k!=="url")))throw Error("unsupported internal link");
 if(s.baselineOffset&&s.baselineOffset!=="NONE")throw Error("unsupported baseline style");
 return {text:r.content??"",bold:s.bold===true,italic:s.italic===true,underline:s.underline===true,strike:s.strikethrough===true,link:link?.url??null}
}
export function projectDocument(mapping,doc){
 if(mapping?.entry_type!=="article")return reject("category guides excluded from article pilot");
 const observation=doc?.syncObservation;
 const revision=observation?.kind==="drive_version"&&typeof observation.version==="string"&&/^[0-9]{1,30}$/.test(observation.version)?"drive:"+observation.version:!observation?doc?.revisionId:null;
 if(!sourceId.test(mapping.source_id??"")||!docId.test(mapping.drive_document_id??"")||doc?.documentId!==mapping.drive_document_id||!revision)return reject("identity or revision missing/mismatched");
 if(!["PREVIEW_WITHOUT_SUGGESTIONS","SUGGESTIONS_INLINE"].includes(doc.suggestionsViewMode))return reject("unknown suggestions view");
 if(containsSuggestion(doc))return reject("pending suggestions require review");
 const tabs=doc.tabs??[];if(tabs.length!==1)return reject("requires exactly one document tab");
 const tab=tabs[0];if(tab.parentTabId||Object.keys(tab.footnotes??{}).length||Object.keys(tab.positionedObjects??{}).length)return reject("unsupported tab content");
 const content=tab.body?.content;if(!Array.isArray(content))return reject("body missing");
 const blocks=content.filter((b,i)=>!(i===0&&b.sectionBreak));
 if(blocks.some(b=>!b.paragraph||hasSuggestion(b)||hasSuggestion(b.paragraph)))return reject("unsupported block or suggestion");
 const ps=blocks.map(b=>b.paragraph),text=ps.map(p=>rawText(p).trim());
 if(ps[0]?.paragraphStyle?.namedStyleType!=="TITLE"||text[0]!==mapping.title||text[1]!==("World Anvil ID: "+mapping.source_id)||headerPrefixes.some((p,i)=>!text[i+2]?.startsWith(p))||text[7]!=="")return reject("unexpected migration header");
 if(ps.slice(0,8).some(p=>p.elements?.some(e=>!e.textRun||hasSuggestion(e)||hasSuggestion(e.textRun))))return reject("unsupported header content");
 const result=[];
 try{
  for(const p of ps.slice(8)){
   const style=p.paragraphStyle?.namedStyleType??"NORMAL_TEXT";
   if(!styleNames.has(style)||p.bullet||p.paragraphStyle?.bullet||p.positionedObjectIds?.length)throw Error("unsupported paragraph structure");
   const runs=(p.elements??[]).map(run);
   result.push({style,runs});
  }
 }catch(e){return reject(e.message)}
 if(!result.some(p=>p.runs.some(r=>r.text.trim())))return reject("empty article projection");
 // Store the native text and formatting separately from the recovered BBCode.
 // Treat every link as inert data; resolve against the private manifest before rendering.
 return {status:"ready",source_id:mapping.source_id,document_id:doc.documentId,revision,blocks:result}
}
export function classifyChange(previous,next){
 if(next?.status!=="ready")return "blocked";
 if(!previous)return "baseline_required";
 if(previous.source_id!==next.source_id||previous.document_id!==next.document_id)return "identity_conflict";
 const same=JSON.stringify(previous.blocks)===JSON.stringify(next.blocks);
 if(previous.revision===next.revision&&!same)return "revision_conflict";
 return same?"unchanged":"review_required"
}
