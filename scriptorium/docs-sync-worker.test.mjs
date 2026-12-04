import assert from 'node:assert/strict';
import { ProjectionStore } from './docs-sync-store.mjs';
import { stageCandidate } from './docs-sync-worker.mjs';
const mapping={source_id:'synthetic-a',drive_document_id:'synthetic-doc'};
const p={status:'ready',source_id:mapping.source_id,document_id:mapping.drive_document_id,revision:'r1',blocks:[{style:'NORMAL_TEXT',runs:[{text:'first'}]}]};
const q={...p,revision:'r2',blocks:[{style:'NORMAL_TEXT',runs:[{text:'second'}]}]};
const s=new ProjectionStore([{source_id:mapping.source_id,document_id:mapping.drive_document_id}]);
const attempt=(readDocument)=>stageCandidate(mapping,{store:s,readDocument,projectDocument:(_,doc)=>doc});
try {
  assert.equal((await attempt(async()=>p)).status,'baseline_staged');
  assert.equal((await attempt(async()=>p)).status,'unchanged');
  let reads=0;
  assert.equal((await attempt(async()=>++reads===1?p:q)).status,'source_changed');
  assert.equal(s.head(mapping.source_id).version,1);
  assert.equal((await attempt(async()=>({status:'blocked'}))).status,'blocked');
  assert.equal((await attempt(async()=>{throw Error('transport')})).status,'read_failed');
  assert.equal((await attempt(async()=>({...q,document_id:'wrong'}))).status,'identity_conflict');
  reads=0;
  assert.equal((await attempt(async()=>{if(++reads===2)s.stage(q,1);return q})).status,'stale_generation');
  assert.equal(s.head(mapping.source_id).version,2);
  assert.equal((await attempt(async id=>{assert.equal(id,mapping.drive_document_id);return q})).status,'unchanged');
  console.log('12 synthetic orchestration assertions passed');
} finally {s.close()}
