import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, copyFile, writeFile, rm} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const run = promisify(execFile);
const source = fileURLToPath(new URL('../scripts/build_experience_kb_index.mjs', import.meta.url));

test('knowledge indexing requires confirmation and resumes with a local mock', async t => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'sxd-index-test-'));
  let calls = 0;
  const server = http.createServer(async (req, res) => {
    calls++;
    for await (const _ of req) {}
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({output:{embeddings:[{embedding:[0.1, 0.2]}]}}));
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    if (path.dirname(temp) !== path.resolve(os.tmpdir()) || !path.basename(temp).startsWith('sxd-index-test-')) throw Error('Unexpected temporary path');
    await rm(temp, {recursive:true, force:true});
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const data = path.join(temp, 'data', 'artifacts');
  await mkdir(path.join(data, 'images'), {recursive:true});
  await mkdir(path.join(temp, 'scripts'));
  const script = path.join(temp, 'scripts', 'build_experience_kb_index.mjs');
  await copyFile(source, script);
  await writeFile(path.join(data, 'experience-knowledge.jsonl'), ['a','b'].map(id => JSON.stringify({id, knowledge_base:{image_file:`images/${id}.jpg`}})).join('\n'));
  for (const id of ['a','b']) await writeFile(path.join(data, 'images', `${id}.jpg`), 'mock image');
  const env = {...process.env, DASHSCOPE_API_KEY:'local-test', DASHSCOPE_BASE_URL:`http://127.0.0.1:${server.address().port}`, EMBEDDING_MODEL:'test-model'};
  const invoke = args => run(process.execPath, [script, ...args], {env, windowsHide:true});
  await assert.rejects(invoke([]), error => error.code === 2);
  assert.equal(calls, 0);
  await invoke(['--confirm-paid', '--limit=1']);
  assert.equal(calls, 1);
  await invoke(['--confirm-paid', '--limit=1']);
  assert.equal(calls, 2);
  await invoke(['--confirm-paid']);
  assert.equal(calls, 2);
  const db = new DatabaseSync(path.join(data, 'experience-vectors.sqlite3'), {readOnly:true});
  try { assert.equal(db.prepare('SELECT COUNT(*) AS count FROM image_vectors').get().count, 2); }
  finally { db.close(); }
});
