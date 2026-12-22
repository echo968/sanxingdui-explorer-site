import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const defaultRoot=fileURLToPath(new URL('../data/artifacts/',import.meta.url));
export const knowledgeRoot=()=>path.resolve(defaultRoot);
let cache;

async function records(){
 if(cache)return cache;
 const root=knowledgeRoot();
 try{
  const lines=(await readFile(path.join(root,'experience-knowledge.jsonl'),'utf8')).split(/\r?\n/).filter(Boolean);
  const loaded=[];
  for(const line of lines){
   let r;try{r=JSON.parse(line);}catch{continue;}
   const imageFile=r.knowledge_base?.image_file;
   if(!r.id||!r.name||typeof imageFile!=='string'||!/^images[\\/][^\\/]+\.(jpg|jpeg|png|webp)$/i.test(imageFile))continue;
   const imagePath=path.resolve(root,imageFile);
   if(!imagePath.startsWith(root+path.sep))continue;
   try{const info=await stat(imagePath);if(!info.isFile())continue;}catch{continue;}
   loaded.push({...r,_imagePath:imagePath});
  }
  cache=loaded;
 }catch{cache=[];}
 return cache;
}

function norm(s=''){return String(s).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');}
function namesOf(r){
 const out=[r.name,...(Array.isArray(r.alternate_names)?r.alternate_names:[])].filter(Boolean);
 if(/大立人/.test(r.name))out.push('大立人','青铜大立人','青铜大立人像');
 if(/纵目/.test(r.name))out.push('纵目面具','纵目大面具','青铜纵目面具');
 if(/神树/.test(r.name))out.push('神树','青铜神树','一号青铜神树');
 if(/金杖/.test(r.name))out.push('金杖','三星堆金杖');
 return [...new Set(out.map(norm).filter(x=>x.length>=2))];
}
function score(r,q){
 const names=namesOf(r);let best=0;
 for(const n of names){
  if(q.includes(n))best=Math.max(best,100+n.length);
  else if(n.endsWith('像')&&q.includes(n.slice(0,-1)))best=Math.max(best,90+n.length);
 }
 const inventory=norm(r.museum_inventory_number||'');if(inventory&&inventory.length>3&&q.includes(inventory))best=Math.max(best,150);
 return best;
}
const featured=['铜神树','大立人像','大型纵目人面具','金杖','太阳形器','戴兽冠青铜人'];
export async function findKnowledge(query,{limit=5,fallback=false}={}){
 const all=await records(),q=norm(query);
 if(!q)return fallback?featuredRecords(all,limit):[];
 const ranked=all.map(r=>({r,score:score(r,q)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||String(b.r.description||'').length-String(a.r.description||'').length);
 if(ranked.length)return uniqueRecords(ranked.map(x=>x.r),limit);
 return fallback?featuredRecords(all,limit):[];
}
function uniqueRecords(list,limit){const seen=new Set(),out=[];for(const r of list){const key=`${r.name}|${r.museum_inventory_number||r.id}`;if(seen.has(key))continue;seen.add(key);out.push(r);if(out.length>=limit)break;}return out;}
function featuredRecords(all,limit){const picks=[];for(const term of featured){const target=norm(term);const found=all.find(r=>namesOf(r).includes(target))||all.find(r=>norm(r.name).includes(target));if(found)picks.push(found);}return uniqueRecords(picks,limit);}
export function knowledgeCard(r){
 const src=r.sources?.[0]||{},dim=r.dimensions?.value?`${r.dimensions.value} ${r.dimensions.unit||''}`.trim():'';
 return {id:r.id,name:r.name,inventoryNumber:r.museum_inventory_number||'',category:r.category||'',materials:(r.materials_and_techniques||[]).join('、'),dimensions:dim,discovery:r.discovery?.context||'三星堆遗址',excavationUnit:r.discovery?.excavation_unit||'',description:String(r.description||'').slice(0,1200),sourceTitle:src.title||'本地扫描图录',sourceLocator:src.locator||'',reviewStatus:r.record_status||'needs_review',rightsStatus:r.media?.[0]?.rights_status||'unknown',imageUrl:`/api/knowledge/images/${encodeURIComponent(r.id)}`};
}
export async function knowledgeStatus(){const all=await records();return {available:all.length>0,records:all.length,images:all.length,pendingReview:all.filter(r=>r.record_status!=='verified').length};}
export async function knowledgeImage(id){if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id||''))return null;const r=(await records()).find(x=>x.id===id);if(!r)return null;return {path:r._imagePath,record:knowledgeCard(r)};}
export async function findKnowledgeById(id){if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id||''))return null;return (await records()).find(x=>x.id===id)||null;}
export async function knowledgeImageData(r){const ext=path.extname(r._imagePath).toLowerCase();const mime={'.jpg':'jpeg','.jpeg':'jpeg','.png':'png','.webp':'webp'}[ext];return `data:image/${mime};base64,${(await readFile(r._imagePath)).toString('base64')}`;}
export function visualFacts(r){return [r.name,r.category,(r.materials_and_techniques||[]).join('、'),r.dimensions?.value?`尺寸：${r.dimensions.value}${r.dimensions.unit||''}`:'',r.discovery?.excavation_unit?`出土单位：${r.discovery.excavation_unit}`:'',r.description||''].filter(Boolean).join('；').slice(0,1600);}
