import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {spawn, spawnSync, execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function unusedPort() {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('main site serves the integrated experiences and shared knowledge', {timeout:90000}, async t => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'sxd-experience-test-'));
  const embedding = http.createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/health') return res.end(JSON.stringify({ready:true, model:'BAAI/bge-m3@694b61558aea4ae2512ed8d0e189d5cf8adc2259'}));
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url === '/images/generations') {
      return res.end(JSON.stringify({data:[{b64_json:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII='}]}));
    }
    const input = JSON.parse(body || '{}').input || [];
    res.end(JSON.stringify({embeddings:input.map(() => Array(1024).fill(0))}));
  });
  let child;
  t.after(async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    embedding.closeAllConnections();
    await new Promise(resolve => embedding.close(resolve));
    if (path.dirname(temp) !== path.resolve(os.tmpdir()) || !path.basename(temp).startsWith('sxd-experience-test-')) throw Error('Unexpected temporary path');
    await rm(temp, {recursive:true, force:true});
  });
  const embeddingPort = await listen(embedding);
  const port = await unusedPort();
  child = spawn(process.execPath, ['server.js'], {cwd:root, windowsHide:true, env:{
    ...process.env, PORT:String(port), NODE_ENV:'test',
    SANXINGDUI_DATABASE_PATH:path.join(temp, 'app.sqlite'),
    EXPERIENCE_STORAGE_ROOT:path.join(temp, 'experiences'),
    SANXINGDUI_INITIAL_USERNAME:'', SANXINGDUI_INITIAL_PASSWORD:'', SANXINGDUI_ALLOW_REGISTRATION:'true',
    EXPERIENCE_SKIP_WINDOWS_USER_ENV:'1', AI_MODE:'live', AGNES_API_KEY:'', ARK_API_KEY:'local-test', DASHSCOPE_API_KEY:'', FFMPEG_PATH:'',
    IMAGE_PROVIDER:'volcengine', ARK_BASE_URL:`http://127.0.0.1:${embeddingPort}`,
    DEEPSEEK_API_KEY:'', ZHIPU_API_KEY:'', RAG_EMBEDDING_URL:`http://127.0.0.1:${embeddingPort}`,
  }, stdio:['ignore', 'pipe', 'pipe']});
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output = (output + chunk).slice(-16000); });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 150; attempt++) {
    try { ready = (await fetch(`${base}/api/auth/status`)).ok; } catch {}
    if (ready || child.exitCode !== null) break;
    await delay(100);
  }
  assert.ok(ready, `Main site did not start: ${output}`);
  assert.equal((await fetch(`${base}/experience/game/`, {redirect:'manual'})).status, 302);
  const registration = await fetch(`${base}/api/auth/register`, {
    method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({username:'experience-test', password:'test-password-12345'}),
  });
  assert.equal(registration.status, 201);
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  const {user} = await registration.json();
  const hasFfmpeg = spawnSync('ffmpeg', ['-version'], {windowsHide:true}).status === 0;
  const shotId = randomUUID();
  if (hasFfmpeg) {
    const videoDir = path.join(temp, 'experiences', String(user.id), 'video');
    await mkdir(path.join(videoDir, 'media'), {recursive:true});
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=320x180:r=24', '-t', '1', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', path.join(videoDir, 'media', `${shotId}.mp4`)], {windowsHide:true});
    await writeFile(path.join(videoDir, 'state.json'), JSON.stringify({projects:{}, jobs:{
      [shotId]:{id:shotId, type:'video', status:'completed', url:`/media/${shotId}.mp4`},
    }}));
  }
  const request = (url, options = {}) => fetch(base + url, {...options, headers:{cookie, ...options.headers}});
  for (const kind of ['game', 'video', 'diy']) {
    assert.equal((await request(`/experience/${kind}/`)).status, 200);
    assert.equal((await request(`/experience/${kind}/app/`)).status, 200);
    assert.equal((await request(`/experience/${kind}/background.png`, {method:'HEAD'})).status, 200);
  }
  assert.equal((await request('/experience/game/app/assets/grotto-v29/grotto-accessible.glb', {method:'HEAD'})).status, 200);
  const video = await request('/experience/video/api/knowledge/status');
  assert.equal(video.status, 200);
  assert.equal((await video.json()).records, 300);
  const status = await request('/experience/diy/api/kb/status');
  assert.equal(status.status, 200);
  assert.equal((await status.json()).records, 300);
  const search = await request('/experience/diy/api/kb/search', {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({query:'青铜神树'}),
  });
  assert.equal(search.status, 200);
  const result = await search.json();
  assert.ok(result.results.length > 0);
  assert.ok(result.results[0].imageUrl.startsWith('/experience/diy/api/'));
  const image = await request(result.results[0].imageUrl);
  assert.equal(image.status, 200);
  assert.ok((await image.arrayBuffer()).byteLength > 0);
  assert.equal((await request('/experience/video/api/knowledge/images/book-2009-001')).status, 200);
  const jsonPost = (url, body) => request(url, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
  const created = await jsonPost('/experience/diy/api/ai/lineart-jobs', {description:'青铜纹样线稿', referenceIds:['book-2009-001']});
  assert.equal(created.status, 202);
  const {id:lineartId} = await created.json();
  let lineart;
  for (let i = 0; i < 100; i++) {
    lineart = await (await request(`/experience/diy/api/ai/lineart-jobs/${lineartId}`)).json();
    if (!['submitting','running','pending'].includes(lineart.status)) break;
    await delay(50);
  }
  assert.equal(lineart.status, 'succeeded', lineart.message);
  const candidate = lineart.candidates[0];
  assert.equal((await request(candidate.imageUrl)).status, 200);
  const imported = await jsonPost('/experience/diy/api/projects/import-ai-lineart', {candidateId:candidate.id, projectName:'测试'});
  assert.equal(imported.status, 201);
  const project = {id:'integration-project', brief:{topic:'测试'}, shots:[], updatedAt:Date.now()};
  assert.equal((await jsonPost('/experience/video/api/projects', {project})).status, 200);
  const projects = await (await request('/experience/video/api/projects')).json();
  assert.equal(projects[0].id, project.id);
  if (hasFfmpeg) {
    const shot = {id:'shot-1', duration:0.5, trimStart:0, trimEnd:0, acceptedId:'version-1', versions:[{id:'version-1', taskId:shotId}]};
    const submitted = await jsonPost('/experience/video/api/compose/jobs', {project:{brief:{aspect:'16:9', narration:false, subtitles:false}, music:'none', shots:[shot]}});
    assert.equal(submitted.status, 202);
    const job = await submitted.json();
    let result;
    for (let i = 0; i < 300; i++) {
      result = await (await request(`/experience/video/api/compose/jobs/${job.id}`)).json();
      if (result.status !== 'running') break;
      await delay(100);
    }
    assert.equal(result.status, 'completed', result.error);
    const media = await request(result.url);
    assert.equal(media.status, 200);
    assert.ok((await media.arrayBuffer()).byteLength > 100);
  } else {
    t.diagnostic('FFmpeg unavailable, local video composition was not tested.');
  }
});
