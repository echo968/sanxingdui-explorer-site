import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {validateVideoRequest} from './video-providers.mjs';
import * as live from './video-live.mjs';
import {knowledgeImage,knowledgeStatus} from './video-knowledge.mjs';
const root=fileURLToPath(new URL('../dist/experience/video/app/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4'};
export function createServer(){return http.createServer(async(req,res)=>{
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 try{
  const host=new URL('http://'+req.headers.host).hostname;
  if(!['127.0.0.1','localhost','[::1]'].includes(host))return json(403,{error:'仅允许本机访问'});
  const url=new URL(req.url,'http://localhost'),p=url.pathname;
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
  if(p.startsWith('/api/')){
   const origin=req.headers.origin;if(origin&&new URL(origin).host!==req.headers.host)return json(403,{error:'请求来源不匹配'});
   if(p==='/api/config'&&req.method==='GET')return json(200,process.env.AI_MODE==='live'?{mode:'live',...live.readiness()}:{mode:'demo'});
   if(p==='/api/knowledge/status'&&req.method==='GET')return json(200,await knowledgeStatus());
   const knowledgeImageMatch=req.method==='GET'&&/^\/api\/knowledge\/images\/[^/]+$/.test(p)?p.split('/').at(-1):null;
   if(knowledgeImageMatch){const asset=await knowledgeImage(decodeURIComponent(knowledgeImageMatch));if(!asset)return json(404,{error:'本地文物参考图不存在'});const bytes=await readFile(asset.path);res.writeHead(200,{'Content-Type':'image/'+(path.extname(asset.path).toLowerCase()==='.png'?'png':path.extname(asset.path).toLowerCase()==='.webp'?'webp':'jpeg'),'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'});return res.end(bytes);}
   if(process.env.AI_MODE!=='live')return json(503,{error:'当前为演示模式，未调用外部 AI 服务。'});
   let body;if(req.method==='POST'){
    if(!req.headers['content-type']?.startsWith('application/json'))return json(415,{error:'需要 JSON 请求'});
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>16*1024*1024)return json(413,{error:'请求体超过限制'});chunks.push(chunk);}try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{return json(400,{error:'JSON 格式错误'});}
   }
   if(req.method==='GET'&&p==='/api/projects')return json(200,live.projectList());
   if(req.method==='POST'&&p==='/api/projects'){await live.saveProject(body?.project);return json(200,{saved:true});}
   if(req.method==='POST'&&p==='/api/text')return json(200,await live.generateText(body||{}));
   if(req.method==='POST'&&p==='/api/images')return json(200,await live.generateImage(body||{}));
   if(req.method==='POST'&&p==='/api/speech')return json(503,{error:'尚未接入独立语音合成服务。'});
   if(req.method==='POST'&&p==='/api/video/jobs'){validateVideoRequest(body);return json(202,await live.submitVideo(body));}
   if(req.method==='GET'&&/^\/api\/(video|compose)\/jobs\/[^/]+$/.test(p))return json(200,await live.taskStatus(decodeURIComponent(p.split('/').at(-1))));
   if(req.method==='POST'&&p==='/api/compose/jobs')return json(202,await live.compose(body?.project));
   return json(404,{error:'接口不存在'});
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
  if(p.startsWith('/media/')){
   const file=live.mediaPath(p);let size;try{size=(await stat(file)).size;}catch{return json(404,{error:'本地媒体文件不存在'});}
   const headers={'Content-Type':mime[path.extname(file)],'Accept-Ranges':'bytes','Cache-Control':'private, max-age=3600'};
   let start=0,end=size-1,status=200;
   if(req.headers.range){const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!m||(!m[1]&&!m[2])){res.writeHead(416,{'Content-Range':`bytes */${size}`});return res.end();}start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));end=m[1]&&m[2]?Math.min(Number(m[2]),size-1):size-1;if(start>end||start>=size){res.writeHead(416,{'Content-Range':`bytes */${size}`});return res.end();}status=206;headers['Content-Range']=`bytes ${start}-${end}/${size}`;}
   headers['Content-Length']=end-start+1;res.writeHead(status,headers);if(req.method==='HEAD')return res.end();createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);return;
  }
  const candidate=path.resolve(root,'.'+decodeURIComponent(p==='/'?'/index.html':p));
  if(!candidate.startsWith(path.resolve(root)+path.sep)){res.writeHead(403);return res.end();}
  try{const bytes=await readFile(candidate);res.writeHead(200,{'Content-Type':mime[path.extname(candidate)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);}catch{res.writeHead(404);res.end('Not found');}
 }catch(e){if(res.headersSent)return res.destroy();json(e.status||502,{error:e.publicMessage||'服务请求失败，请检查服务端配置或稍后重试。'});}
});}
