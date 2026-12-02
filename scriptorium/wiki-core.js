export function tokenizeWiki(source){
 const parts=[],s=String(source??"");let last=0;
 const re=/@\[(.*?)\]\((?:[a-zA-Z][\w-]*:)?([0-9a-f-]{36})\)|\[(?:article|category):([0-9a-f-]{36})(?:\|([^\]]*))?\]|\[img:([^\]]+)\]|\[(\/?)(h[1-4]|b|i|u|p|br|quote|ul|ol|li|table|tr|td|th|list)(?:[|=][^\]]*)?\]/gi;
 for(const m of s.matchAll(re)){if(m.index>last)parts.push({type:"text",text:s.slice(last,m.index)});if(m[2]||m[3])parts.push({type:"link",id:(m[2]||m[3]).toLowerCase(),text:m[1]??m[4]??""});else if(m[5])parts.push({type:"image",text:m[5]});else parts.push({type:"tag",tag:m[7].toLowerCase(),close:m[6]==="/"});last=m.index+m[0].length}
 if(last<s.length)parts.push({type:"text",text:s.slice(last)});return parts;
}

export function getPath(entries,id){
 const map=new Map(entries.map(e=>[e.source_id,e])),seen=new Set(),path=[];let cur=map.get(id);
 while(cur&&!seen.has(cur.source_id)){seen.add(cur.source_id);path.unshift(cur);cur=map.get(cur.parent_id)}return path;
}

export function getRelated(entries,links,id){
 const map=new Map(entries.map(e=>[e.source_id,e]));const out=new Map(),incoming=new Map(),pending=[],suggestions=[];
 for(const e of links){if(e.evidence_kind==="suggested"){if(e.source_id===id||e.target_id===id)suggestions.push(e);continue}if(e.source_id===id){if(!e.target_id||!map.has(e.target_id))pending.push(e);else if(e.target_id!==id){const a=out.get(e.target_id)||[];a.push(e);out.set(e.target_id,a)}}if(e.target_id===id&&e.source_id!==id&&map.has(e.source_id)){const a=incoming.get(e.source_id)||[];a.push(e);incoming.set(e.source_id,a)}}
 const sorted=m=>[...m].map(([k,evidence])=>({entry:map.get(k),evidence})).sort((a,b)=>a.entry.title.localeCompare(b.entry.title));
 return {out:sorted(out),incoming:sorted(incoming),pending,suggestions};
}

export function searchEntries(entries,query){
 const q=String(query??"").trim().toLocaleLowerCase();if(!q)return [];
 return entries.map(e=>{const names=[e.title,...(e.aliases||[])].map(x=>String(x).toLocaleLowerCase());const rank=names.some(n=>n===q)?0:names.some(n=>n.startsWith(q))?1:names.some(n=>n.includes(q))?2:3;return {e,rank}}).filter(x=>x.rank<3).sort((a,b)=>a.rank-b.rank||a.e.title.localeCompare(b.e.title)).map(x=>x.e);
}
