import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

const databasePath = fileURLToPath(new URL('../data/artifacts/experience-vectors.sqlite3', import.meta.url));

export function readKnowledgeVectors(command, model) {
  if (!['stats', 'get'].includes(command)) throw new Error('未知知识库查询');
  if (!existsSync(databasePath)) {
    return command === 'stats' ? {indexed:0, updatedAt:null, model:null} : {vectors:{}};
  }
  const db = new DatabaseSync(databasePath, {readOnly:true});
  try {
    if (command === 'stats') {
      const row = db.prepare('SELECT COUNT(*) AS indexed, MAX(updated_at) AS updatedAt, MAX(model) AS model FROM image_vectors WHERE model = ?').get(model);
      return {...row};
    }
    const rows = db.prepare('SELECT record_id, vector_json FROM image_vectors WHERE model = ?').all(model);
    return {vectors:Object.fromEntries(rows.map(row => [row.record_id, JSON.parse(row.vector_json)]))};
  } finally {
    db.close();
  }
}
