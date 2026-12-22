import {uid,makeOptions,makeScripts} from './domain.js';
import {artUrl} from './art.js';
let config={mode:'demo'};
let tasks={};try{tasks=JSON.parse(localStorage.getItem('sxd-tasks')||'{}');}catch{}
const save=()=>localStorage.setItem('sxd-tasks',JSON.stringify(tasks));
async function request(path,body){const r=await fetch('/experience/video/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});let d=await r.json();if(!r.ok)throw Error(d.error||'服务暂时不可用，请重试');return d;}
export const api={
 async init(){try{const r=await fetch('/experience/video/api/config');if(r.ok&&r.headers.get('content-type')?.includes('json'))config=await r.json();}catch{}return config;},
 get mode(){return config.mode;},
 async text(action,project,segmentId){if(config.mode==='live')return request('text',{action,project,segmentId});await new Promise(r=>setTimeout(r,650));return action==='options'?makeOptions(project):makeScripts(project);},
 async image(project,shot){if(config.mode==='live')return request('images',{project,shot});await new Promise(r=>setTimeout(r,500));const variant=(shot.asset.variant||0)+1;return {...shot.asset,id:uid(),url:artUrl(shot.asset.artifact,variant),kind:'demo',variant};},
 async projects(){return config.mode==='live'?request('projects'):[];},
 async saveProject(project){if(config.mode==='live')return request('projects',{project});},
 async start(project,shot,fail=false){const option=project.options.find(o=>o.id===project.selectedOption),script=project.scripts.find(s=>s.id===shot.scriptId);const key=JSON.stringify([project.id,shot.id,shot.versions.length,shot.asset.id,shot.description,shot.motion,shot.duration,project.brief.aspect,project.selectedOption,option?.description,script?.text]);if(config.mode==='live')return request('video/jobs',{projectId:project.id,aspect:project.brief.aspect,shot,idempotencyKey:key,context:{brief:project.brief,option,script},approval:{scriptConfirmed:project.scriptConfirmed,boardConfirmed:project.boardConfirmed,shots:project.shots.map(s=>({id:s.id,locked:s.locked})),scripts:project.scripts}});let old=Object.values(tasks).find(t=>t.key===key&&!['failed','completed'].includes(t.status));if(old)return old;const t={id:uid(),key,status:'queued',createdAt:Date.now(),fail,demo:true};tasks[t.id]=t;save();return t;},
 async status(id){if(config.mode==='live')return request(`video/jobs/${encodeURIComponent(id)}`);let t=tasks[id];if(!t)throw Error('演示任务记录不存在，请重新生成');const age=Date.now()-t.createdAt;t.status=age<900?'queued':age<2600?'running':t.fail?'failed':'completed';if(t.status==='failed')t.error='演示失败：用于体验失败恢复，请点击重试。';save();return {...t};},
 async voice(body){return request('speech',body);},
 async compose(body){return request('compose/jobs',body);},
 async composeStatus(id){return request(`compose/jobs/${encodeURIComponent(id)}`);}
};
