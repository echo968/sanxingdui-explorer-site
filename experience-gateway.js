const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const {fork} = require('node:child_process');

const workers = new Map();
const root = __dirname;
function worker(kind, id) {
  const key = `${kind}:${id}`;
  if (workers.has(key)) return workers.get(key).ready;
  const directory = path.join(process.env.EXPERIENCE_STORAGE_ROOT || path.join(root, 'storage', 'experiences'), String(id), kind);
  fs.mkdirSync(directory, {recursive:true});
  const child = fork(path.join(root, 'experience-worker.mjs'), [kind], {
    env:{...process.env, EXPERIENCE_DATA_DIR:directory},
    stdio:['ignore','ignore','inherit','ipc'], windowsHide:true
  });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill(); reject(Error('体验服务启动超时')); }, 20000);
    child.once('message', msg => { clearTimeout(timer); msg.port ? resolve(msg.port) : reject(Error('体验服务启动失败')); });
    child.once('exit', () => { clearTimeout(timer); reject(Error('体验服务已停止')); });
    child.once('error', err => { clearTimeout(timer); reject(err); });
  });
  workers.set(key, {child, ready});
  child.once('exit', () => { if (workers.get(key)?.child === child) workers.delete(key); });
  ready.catch(() => { child.kill(); workers.delete(key); });
  return ready;
}
function rewrite(value, prefix, outbound) {
  if (typeof value === 'string') {
    if (outbound) return /^\/(api|media|generated)\//.test(value) ? prefix + value : value;
    return value.startsWith(prefix + '/') ? value.slice(prefix.length) : value;
  }
  if (Array.isArray(value)) return value.map(v => rewrite(v, prefix, outbound));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,rewrite(v,prefix,outbound)]));
  return value;
}
async function proxy(req, res, url, kind, id) {
  if (!['GET','HEAD','POST','OPTIONS'].includes(req.method)) { res.writeHead(405); return res.end(); }
  if (!['GET','HEAD'].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin) { try { if (new URL(origin).host !== req.headers.host) throw Error(); } catch { res.writeHead(403); return res.end('请求来源不匹配'); } }
  }
  const prefix = `/experience/${kind}`;
  const target = url.pathname.slice(prefix.length) + url.search;
  let body;
  if (req.method === 'POST') {
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 20*1024*1024) { res.writeHead(413); return res.end(); } chunks.push(chunk); }
    body = Buffer.concat(chunks);
    if (req.headers['content-type']?.includes('application/json')) {
      try { body = Buffer.from(JSON.stringify(rewrite(JSON.parse(body.toString()), prefix, false))); }
      catch { res.writeHead(400); return res.end('JSON 格式错误'); }
    }
  }
  const port = await worker(kind, id);
  const headers = {'host':`127.0.0.1:${port}`};
  for (const name of ['content-type','range','accept']) if (req.headers[name]) headers[name] = req.headers[name];
  if (body) headers['content-length'] = body.length;
  const upstream = http.request({hostname:'127.0.0.1',port,path:target,method:req.method,headers}, incoming => {
    const out = {...incoming.headers};
    for (const name of ['access-control-allow-origin','set-cookie','transfer-encoding','connection','keep-alive','trailer','upgrade']) delete out[name];
    out['cache-control'] = 'no-store';
    if (req.method !== 'HEAD' && String(out['content-type'] || '').includes('application/json')) {
      const chunks = [];
      incoming.on('data', chunk => chunks.push(chunk));
      incoming.on('end', () => {
        try {
          const data = Buffer.from(JSON.stringify(rewrite(JSON.parse(Buffer.concat(chunks).toString()), prefix, true)));
          delete out['content-length']; out['content-length'] = data.length;
          res.writeHead(incoming.statusCode, out); res.end(data);
        } catch { if (!res.headersSent) { res.writeHead(502); res.end('体验服务响应无效'); } }
      });
    } else { res.writeHead(incoming.statusCode, out); incoming.pipe(res); }
    incoming.on('error', () => res.destroy());
  });
  upstream.on('error', () => { if (res.headersSent) res.destroy(); else { res.writeHead(502); res.end('体验服务暂时不可用'); } });
  res.on('close', () => upstream.destroy());
  upstream.end(body);
}
async function handleExperience(req, res, url, getUser, serveStatic) {
  if (!url.pathname.startsWith('/experience/')) return false;
  if (['/experience/entrance.css','/experience/hub.css'].includes(url.pathname) && ['GET','HEAD'].includes(req.method)) {
    serveStatic(req,res,url.pathname); return true;
  }
  const user = getUser(req);
  if (!user || !/^[a-zA-Z0-9_-]+$/.test(String(user.id))) {
    if (url.pathname.includes('/api/') || url.pathname.includes('/media/') || url.pathname.includes('/generated/')) {
      res.writeHead(401, {'content-type':'application/json; charset=utf-8'}); res.end(JSON.stringify({error:'请先登录。'}));
    } else { res.writeHead(302, {location:'/?page=login&returnTo='+encodeURIComponent(url.pathname+url.search)}); res.end(); }
    return true;
  }
  const match = /^\/experience\/(game|video|diy)(\/.*)?$/.exec(url.pathname);
  if (!match) { res.writeHead(404); res.end(); return true; }
  const [,kind,rest=''] = match;
  if ((kind === 'video' && /^\/(api|media)\//.test(rest)) || (kind === 'diy' && /^\/(api|generated)\//.test(rest))) {
    try { await proxy(req,res,url,kind,user.id); } catch { if (!res.headersSent) {res.writeHead(503); res.end('体验服务暂时不可用');} }
    return true;
  }
  if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return true; }
  if (!rest || rest === '/app') { res.writeHead(302,{location:url.pathname+'/'}); res.end(); return true; }
  if (rest === '/session.js') {
    const script = `(()=>{const prefix=${JSON.stringify('experience:'+user.id+':'+kind+':')};const p=Storage.prototype,g=p.getItem,s=p.setItem,r=p.removeItem; p.getItem=function(k){return g.call(this,this===localStorage?prefix+k:k)};p.setItem=function(k,v){return s.call(this,this===localStorage?prefix+k:k,v)};p.removeItem=function(k){return r.call(this,this===localStorage?prefix+k:k)};})();`;
    res.writeHead(200, {'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'}); res.end(req.method==='HEAD'?'':script); return true;
  }
  serveStatic(req,res,url.pathname.endsWith('/') ? url.pathname+'index.html' : url.pathname);
  return true;
}
module.exports = {handleExperience};
process.once('exit', () => { for (const {child} of workers.values()) child.kill(); });
