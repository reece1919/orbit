// Isolated SQLite reference implementation; synthetic data only.
// No network, scheduler, production credentials, or published-content writes.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

export class ProjectionStore {
  constructor(mappings) {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE mapping(source_id TEXT PRIMARY KEY, document_id TEXT UNIQUE NOT NULL);
      CREATE TABLE versions(source_id TEXT NOT NULL REFERENCES mapping(source_id), version INTEGER NOT NULL, digest TEXT NOT NULL, blocks TEXT NOT NULL, source_revision TEXT NOT NULL, PRIMARY KEY(source_id,version));
      CREATE TABLE heads(source_id TEXT PRIMARY KEY REFERENCES mapping(source_id), generation INTEGER NOT NULL, version INTEGER NOT NULL, observed_revision TEXT NOT NULL, FOREIGN KEY(source_id,version) REFERENCES versions(source_id,version));`);
    const insert = this.db.prepare('INSERT INTO mapping VALUES (?,?)');
    for (const m of mappings) insert.run(m.source_id,m.document_id);
  }
  close() { this.db.close(); }
  head(id) {
    return this.db.prepare('SELECT h.*,v.digest FROM heads h JOIN versions v USING(source_id,version) WHERE h.source_id=?').get(id) ?? null;
  }
  version(id,n) {
    const row=this.db.prepare('SELECT * FROM versions WHERE source_id=? AND version=?').get(id,n);
    return row ? {...row,blocks:JSON.parse(row.blocks)} : null;
  }
  stage(projection,expectedGeneration,{beforeCommit}={}) {
    const p=projection;
    if(p?.status!=='ready'||!Array.isArray(p.blocks)||!p.blocks.length||typeof p.revision!=='string'||!p.revision||!Number.isSafeInteger(expectedGeneration)||expectedGeneration<0) return {status:'blocked'};
    const json=JSON.stringify(p.blocks);
    if(Buffer.byteLength(json)>2_000_000) return {status:'blocked'};
    const digest=createHash('sha256').update(json).digest('hex');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const mapping=this.db.prepare('SELECT document_id FROM mapping WHERE source_id=?').get(p.source_id);
      const h=this.head(p.source_id);
      let result;
      if(!mapping||mapping.document_id!==p.document_id) result={status:'identity_conflict'};
      else if((h?.generation??0)!==expectedGeneration) result={status:'stale_generation'};
      else if(h?.observed_revision===p.revision&&h.digest!==digest) result={status:'revision_conflict'};
      else if(h?.digest===digest) {
        if(h.observed_revision!==p.revision) this.db.prepare('UPDATE heads SET observed_revision=?,generation=generation+1 WHERE source_id=?').run(p.revision,p.source_id);
        result={status:'unchanged',version:h.version};
      } else {
        const next=(h?.version??0)+1;
        this.db.prepare('INSERT INTO versions VALUES (?,?,?,?,?)').run(p.source_id,next,digest,json,p.revision);
        this.db.prepare('INSERT INTO heads VALUES (?,?,?,?) ON CONFLICT(source_id) DO UPDATE SET generation=excluded.generation,version=excluded.version,observed_revision=excluded.observed_revision').run(p.source_id,expectedGeneration+1,next,p.revision);
        result={status:h?'review_required':'baseline_staged',version:next};
      }
      // Fault injection for synthetic rollback testing; never expose as a runtime API.
      beforeCommit?.();
      this.db.exec('COMMIT');
      return result;
    } catch(e) { this.db.exec('ROLLBACK'); throw e; }
  }
}
