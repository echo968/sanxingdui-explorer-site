import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const site = fileURLToPath(new URL('../', import.meta.url));
const data = path.join(site, 'data', 'artifacts');
const args = process.argv.slice(2);

if (!args.includes('--confirm-paid')) {
  console.error('此操作会调用付费图像向量服务。确认后使用 --confirm-paid，可用 --limit=10 限制数量。');
  process.exit(2);
}

const envFile = path.join(site, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const key = process.env.DASHSCOPE_API_KEY;
if (!key) {
  console.error('请先在服务端配置 DASHSCOPE_API_KEY。');
  process.exit(2);
}
const limitArg = args.find(arg => arg.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : Infinity;
if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1)) {
  console.error('--limit 需要为正整数。');
  process.exit(2);
}
const base = (process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com').replace(/\/$/, '');
const model = process.env.EMBEDDING_MODEL || 'qwen3-vl-embedding';
const records = fs.readFileSync(path.join(data, 'experience-knowledge.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
const db = new DatabaseSync(path.join(data, 'experience-vectors.sqlite3'));
let completed = 0;
try {
  db.exec('CREATE TABLE IF NOT EXISTS image_vectors (record_id TEXT PRIMARY KEY, vector_json TEXT NOT NULL, model TEXT NOT NULL, updated_at TEXT NOT NULL)');
  const existing = new Set(db.prepare('SELECT record_id FROM image_vectors WHERE model = ?').all(model).map(row => row.record_id));
  const save = db.prepare('INSERT INTO image_vectors (record_id, vector_json, model, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(record_id) DO UPDATE SET vector_json=excluded.vector_json, model=excluded.model, updated_at=excluded.updated_at');
  for (const record of records) {
    if (existing.has(record.id)) continue;
    if (completed >= limit) break;
    const file = path.resolve(data, record.knowledge_base.image_file);
    if (!file.startsWith(data + path.sep)) throw new Error('知识库图片路径无效。');
    const mime = ({'.png':'png', '.webp':'webp', '.jpg':'jpeg', '.jpeg':'jpeg'})[path.extname(file).toLowerCase()];
    if (!mime) throw new Error('不支持的知识库图片格式。');
    const image = `data:image/${mime};base64,${fs.readFileSync(file).toString('base64')}`;
    const response = await fetch(`${base}/api/v1/services/embeddings/multimodal-embedding/multimodal-embedding`, {
      method:'POST', headers:{Authorization:`Bearer ${key}`, 'Content-Type':'application/json'},
      body:JSON.stringify({model, input:{contents:[{image}]}}), signal:AbortSignal.timeout(90000),
    });
    if (!response.ok) throw new Error(`向量服务返回 HTTP ${response.status}，已停止以避免重复调用。`);
    const output = await response.json();
    const item = output.output?.embeddings?.[0] || output.output?.embedding;
    const vector = item?.embedding || item;
    if (!Array.isArray(vector) || !vector.length || !vector.every(Number.isFinite)) throw new Error('向量服务返回的数据格式无效。');
    save.run(record.id, JSON.stringify(vector), model, new Date().toISOString());
    completed++;
    console.log(`已保存 ${completed} 个向量。`);
  }
  console.log(`本次完成 ${completed} 个向量。`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
