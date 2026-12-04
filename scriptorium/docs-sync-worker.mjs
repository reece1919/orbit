// Isolated orchestration contract. The caller supplies authenticated read and
// synthetic/local store adapters. This module cannot publish or alter canon.
export async function stageCandidate(mapping,{store,readDocument,projectDocument}) {
  const generation=(await store.head(mapping.source_id))?.generation??0;
  let first,second;
  try {
    first=projectDocument(mapping,await readDocument(mapping.drive_document_id));
    if(first.status!=='ready') return {status:'blocked'};
    second=projectDocument(mapping,await readDocument(mapping.drive_document_id));
    if(second.status!=='ready') return {status:'blocked'};
  } catch {return {status:'read_failed'}}
  if(first.source_id!==mapping.source_id||second.source_id!==mapping.source_id||first.document_id!==mapping.drive_document_id||second.document_id!==mapping.drive_document_id) return {status:'identity_conflict'};
  if(first.revision!==second.revision||JSON.stringify(first.blocks)!==JSON.stringify(second.blocks)) return {status:'source_changed'};
  return store.stage(second,generation);
}
