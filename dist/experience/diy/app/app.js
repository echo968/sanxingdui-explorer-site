import * as THREE from 'three';
import { OrbitControls } from './assets/three/examples/jsm/controls/OrbitControls.js';
import { STLExporter } from './assets/three/examples/jsm/exporters/STLExporter.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const canvas = $('#designCanvas');
const ctx = canvas.getContext('2d');
const stage = $('#canvasStage');
const productCanvas = $('#productCanvas');
const statusText = $('#statusText');
const BOUNDS = { x: 90, y: 75, w: 540, h: 710 };
const STORAGE_KEY = 'duizao-diy-projects-v1';
const LEGACY_STORAGE_KEY = 'duizao-diy-guided-diy-v1';
const colors = ['#21965c','#e54032','#f2ad24','#1878b9','#a43ec2','#f06b25','#f2dfb2'];
const linearts = [
  {id:'01',name:'冠戴纵目面具',file:'01_冠戴纵目面具.png',short:'纵目面具'},
  {id:'02',name:'青铜大立人',file:'02_青铜大立人.png',short:'大立人'},
  {id:'03',name:'青铜神鸟',file:'03_青铜神鸟.png',short:'神鸟'},
  {id:'04',name:'青铜神兽',file:'04_青铜神兽.png',short:'神兽'},
  {id:'05',name:'金面青铜人头像',file:'05_金面青铜人头像.png',short:'金面头像'},
  {id:'06',name:'青铜兽首冠人像',file:'06_青铜兽首冠人像.png',short:'兽首冠人'},
  {id:'07',name:'青铜神树',file:'07_青铜神树.png',short:'神树'}
];
const state = { shapes: [], color: colors[0], lineColor:'#d6a73f', base: '#174f3b', width: 1.2, height: 1.2, tool: 'select', view: '2d', grid: true, zoom: 1, guideId: null, guideSource: null, guideName: '', guideMetadata: null, guideStep: 1, drafts: {} };
let projectRecords = [];
let activeProjectId = null;
let selectedId = null;
let drawing = null;
let drag = null;
let undoStack = [];
let redoStack = [];
let toastTimer = 0;
let guideImage = null;
let guideCanvas = null;
let guideGray = null;
let guideSkeleton = null;
let guideLabels = null;
let guideMeta = null;
let guideBounds = null;

// Neutral exposure keeps vivid enamel colors saturated without clipping highlights.
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-.062,.062,.075,-.075,.001,1);
camera.position.set(0,0,.25);
const renderer = new THREE.WebGLRenderer({canvas:productCanvas,alpha:true,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const controls = new OrbitControls(camera,productCanvas);
controls.enableDamping = true;
controls.dampingFactor = .075;
controls.enablePan = false;
controls.minDistance = .14;
controls.maxDistance = .42;
controls.target.set(0,0,0);
const LIGHT_BASE={ambient:1.08,key:1.35,fill:.88,rim:1.25};
const hemiLight=new THREE.HemisphereLight(0xeaf0e5,0x263126,LIGHT_BASE.ambient*4);scene.add(hemiLight);
const keyLight = new THREE.DirectionalLight(0xfff1d7,LIGHT_BASE.key*4);
keyLight.position.set(-.09,.11,.13);keyLight.castShadow=true;keyLight.shadow.mapSize.set(1024,1024);scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xd5eadf,LIGHT_BASE.fill*4);fillLight.position.set(.10,.03,.08);scene.add(fillLight);
const rimLight = new THREE.PointLight(0xffca70,LIGHT_BASE.rim*4,.30);rimLight.position.set(-.07,-.04,-.005);scene.add(rimLight);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(.17,.19),new THREE.MeshStandardMaterial({color:0x252e27,roughness:.92}));
floor.position.z=-.009;floor.receiveShadow=true;scene.add(floor);
let productRoot = new THREE.Group();productRoot.name='Editable fridge magnet';scene.add(productRoot);
let baseMesh = null;
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const goldMaterial = new THREE.MeshPhysicalMaterial({color:0xd6a73f,metalness:.64,roughness:.25,clearcoat:.28,clearcoatRoughness:.22});

function colorMaterial(color){return new THREE.MeshPhysicalMaterial({color:new THREE.Color(color),metalness:.045,roughness:.23,clearcoat:.48,clearcoatRoughness:.17});}
function roundedShape(w,h,r){
  const s=new THREE.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);return s;
}
function mmPoint(p){return new THREE.Vector3((p.x-360)/540*.068,(430-p.y)/710*.082,0);}
function roundedRectPath(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
function drawBase2d(){
  const b=BOUNDS;ctx.save();ctx.shadowColor='#000b';ctx.shadowBlur=34;ctx.shadowOffsetY=16;roundedRectPath(ctx,b.x,b.y,b.w,b.h,58);ctx.fillStyle='#0a0d0b';ctx.fill();ctx.restore();
  const fill=ctx.createLinearGradient(b.x,b.y,b.x+b.w,b.y+b.h);fill.addColorStop(0,lighten(state.base,10));fill.addColorStop(.46,state.base);fill.addColorStop(1,darken(state.base,18));
  roundedRectPath(ctx,b.x,b.y,b.w,b.h,58);ctx.fillStyle=fill;ctx.fill();
  ctx.save();ctx.shadowColor='#e5bc58aa';ctx.shadowBlur=9;ctx.lineWidth=7;ctx.strokeStyle='#d5ac50';roundedRectPath(ctx,b.x+5,b.y+5,b.w-10,b.h-10,55);ctx.stroke();ctx.restore();
  ctx.lineWidth=1.5;ctx.strokeStyle='#f5d878';roundedRectPath(ctx,b.x+10,b.y+10,b.w-20,b.h-20,51);ctx.stroke();
  ctx.lineWidth=1;ctx.strokeStyle='#ffffff28';roundedRectPath(ctx,b.x+19,b.y+19,b.w-38,b.h-38,45);ctx.stroke();
  const sheen=ctx.createLinearGradient(b.x,b.y,b.x+b.w,b.y+b.h);sheen.addColorStop(0,'#ffffff12');sheen.addColorStop(.32,'transparent');sheen.addColorStop(1,'#0000001e');roundedRectPath(ctx,b.x+13,b.y+13,b.w-26,b.h-26,49);ctx.fillStyle=sheen;ctx.fill();
}
function drawPath(points,close=false){ctx.beginPath();if(!points.length)return;ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);if(close)ctx.closePath();}
function drawShape2d(shape){
  if(shape.type==='text'){
    ctx.save();ctx.translate(shape.points[0].x,shape.points[0].y);ctx.rotate(shape.rotation||0);ctx.scale(shape.scale||1,shape.scale||1);ctx.font='700 34px "Microsoft YaHei",serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.shadowColor='#0008';ctx.shadowBlur=4;ctx.shadowOffsetY=3;ctx.lineWidth=3;ctx.strokeStyle='#79501d';ctx.strokeText(shape.text,0,0);ctx.shadowColor='transparent';ctx.fillStyle='#f3d27a';ctx.fillText(shape.text,0,0);ctx.restore();return;
  }
  const paths=shape.type==='completion'?transformedPaths(shape):[transformedPoints(shape)],points=paths.flat();ctx.save();
  if(shape.type==='area'){
    drawPath(paths[0],true);
    ctx.shadowColor='#0009';ctx.shadowBlur=5;ctx.shadowOffsetY=3;const grad=ctx.createLinearGradient(0,shape.bounds?.minY||0,0,shape.bounds?.maxY||canvas.height);grad.addColorStop(0,lighten(shape.color,13));grad.addColorStop(1,darken(shape.color,10));ctx.fillStyle=grad;ctx.fill();ctx.shadowColor='transparent';if(!shape.sourceRegion){ctx.strokeStyle='#e2b649';ctx.lineWidth=Math.max(4,shape.width*2.1);ctx.stroke();ctx.strokeStyle='#fff2ba66';ctx.lineWidth=1.5;ctx.stroke();}
  }else{
    const px=Math.max(1,shape.width/68*540),outlinePx=Math.max(.55,px*.22);const gold=shape.color||'#d6a73f';ctx.lineCap='round';ctx.lineJoin='round';for(const path of paths){if(path.length<2)continue;drawPath(path);ctx.shadowColor='#080a08';ctx.shadowBlur=2;ctx.shadowOffsetY=1;ctx.strokeStyle=darken(gold,36);ctx.lineWidth=px+outlinePx;ctx.stroke();ctx.shadowColor='#f2c65e66';ctx.shadowBlur=1.5;ctx.shadowOffsetY=-.25;ctx.strokeStyle=gold;ctx.lineWidth=px;ctx.stroke();ctx.shadowColor='transparent';ctx.strokeStyle='#fff0b7';ctx.globalAlpha=.32;ctx.lineWidth=Math.max(.35,px*.12);ctx.stroke();ctx.globalAlpha=1;}
  }
  if(shape.id===selectedId){const xs=points.map(p=>p.x),ys=points.map(p=>p.y);ctx.setLineDash([5,4]);ctx.strokeStyle='#e3eea0';ctx.lineWidth=1.5;ctx.shadowColor='transparent';ctx.strokeRect(Math.min(...xs)-12,Math.min(...ys)-12,Math.max(24,Math.max(...xs)-Math.min(...xs)+24),Math.max(24,Math.max(...ys)-Math.min(...ys)+24));ctx.setLineDash([]);}
  ctx.restore();
}
function render2d(){
  ctx.clearRect(0,0,canvas.width,canvas.height);drawBase2d();
  state.shapes.filter(s=>!s.hidden&&s.type==='area').forEach(drawShape2d);
  if(guideCanvas){ctx.save();ctx.globalAlpha=state.guideStep===1?.29:state.guideStep===2?.42:.56;ctx.drawImage(guideCanvas,0,0);ctx.restore();}
  state.shapes.filter(s=>!s.hidden&&s.type!=='area').forEach(drawShape2d);if(drawing)drawShape2d(drawing);
}
let guideLoadToken=0;
function sourceForGuide(id){const custom=state.drafts[id]?.source;if(custom)return custom;const item=linearts.find(x=>x.id===id);return item?`./assets/lineart/${encodeURIComponent(item.file)}`:null;}
function loadCurrentGuide(){
  const token=++guideLoadToken;guideImage=null;guideCanvas=null;guideGray=null;guideSkeleton=null;guideLabels=null;guideMeta=null;guideBounds=null;
  if(!state.guideId){render2d();syncGuideUi();return;}
  const src=state.guideSource||sourceForGuide(state.guideId);if(!src){render2d();syncGuideUi();return;}
  const image=new Image();image.onload=()=>{if(token!==guideLoadToken)return;guideImage=image;const pad=24,roomW=BOUNDS.w-pad*2,roomH=BOUNDS.h-pad*2,scale=Math.min(roomW/image.width,roomH/image.height);const w=Math.round(image.width*scale),h=Math.round(image.height*scale),x=Math.round((canvas.width-w)/2),y=Math.round((canvas.height-h)/2);guideBounds={x,y,w,h};
    const source=document.createElement('canvas');source.width=canvas.width;source.height=canvas.height;const g=source.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(x,y,w,h);g.drawImage(image,x,y,w,h);const pixels=g.getImageData(0,0,canvas.width,canvas.height);guideGray=new Uint8Array(canvas.width*canvas.height);const ink=ctx.createImageData(canvas.width,canvas.height);for(let i=0;i<guideGray.length;i++){const o=i*4,px=i%canvas.width,py=Math.floor(i/canvas.width),inside=px>=x&&px<x+w&&py>=y&&py<y+h;const l=Math.round(.2126*pixels.data[o]+.7152*pixels.data[o+1]+.0722*pixels.data[o+2]);guideGray[i]=l;if(inside){ink.data[o]=226;ink.data[o+1]=204;ink.data[o+2]=143;ink.data[o+3]=Math.round(Math.max(0,255-l)*.88);}}guideSkeleton=thinGuideLines(guideGray,guideBounds);guideCanvas=document.createElement('canvas');guideCanvas.width=canvas.width;guideCanvas.height=canvas.height;guideCanvas.getContext('2d').putImageData(ink,0,0);render2d();syncGuideUi();
  };image.onerror=()=>{if(token===guideLoadToken){toast('线稿图片无法读取');}};image.src=src;
}
function buildSketchCards(){
  const grid=$('#sketchGrid');grid.innerHTML=linearts.map(item=>`<button class="sketch-card" data-sketch="${item.id}" aria-label="选择${item.name}"><img src="./assets/lineart/${encodeURIComponent(item.file)}" alt=""><span><b>${item.id}</b><small>${item.short}</small></span></button>`).join('');
  grid.querySelectorAll('[data-sketch]').forEach(button=>button.addEventListener('click',()=>selectLineart(button.dataset.sketch)));
}
function syncProjectPicker(){const picker=$('#projectPicker');picker.innerHTML=projectRecords.map(p=>`<option value="${p.id}">${escapeHtml(p.name||'未命名项目')}</option>`).join('');picker.value=activeProjectId||'';}
function renderAiProjectSources(){const root=$('#aiProjectSources');if(!root)return;const refs=state.guideMetadata?.references||[];if(!refs.length){root.innerHTML='<p class="layer-note">当前项目没有 AI 文物参考记录。</p>';return;}root.innerHTML=refs.map(r=>`<div class="ai-source-row"><img src="${escapeText(r.imageUrl||'')}" alt=""><span><b>${escapeText(r.name)}</b><small>${escapeText(r.category||'')} · ${escapeText(r.inventoryNumber||'出土编号未载明')}</small><small>${escapeText(r.citation?.title||'来源未载明')} · ${escapeText(r.citation?.locator||'定位未载明')}</small></span></div>`).join('');}
function applyProject(project){
  activeProjectId=project.id;state.shapes=structuredClone(project.shapes||[]);state.base=project.base||'#174f3b';state.color=project.color||colors[0];state.lineColor=project.lineColor||'#d6a73f';state.width=Number(project.width)||1.2;state.height=Number(project.height)||1.2;state.guideId=project.guideId||null;state.guideSource=project.guideSource||null;state.guideName=project.guideName||'';state.guideStep=project.guideStep||1;state.drafts=structuredClone(project.drafts||{});state.guideMetadata=structuredClone(project.guideMetadata||null);state.view='2d';state.zoom=1;undoStack=[];redoStack=[];selectedId=null;$('#projectName').value=project.name||'新建项目';$('#widthSlider').value=state.width;$('#heightSlider').value=state.height;$('#brushReadout').textContent=`${state.width.toFixed(2)} mm`;$('#heightReadout').textContent=`${state.height.toFixed(1)} mm`;$$('.base-choice').forEach(b=>b.classList.toggle('active',b.dataset.base===state.base));controls.reset();setView('2d');setTool(state.guideId?'brush':'select');syncProjectPicker();renderCustomGuideCards();renderAiProjectSources();syncGuideUi();loadCurrentGuide();renderAll();
}
function createProject(name='新建项目',guideId=null,guideSource=null,guideName='',guideMetadata=null){
  if(activeProjectId)persist(false);const id=`project-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,record={id,name,shapes:[],base:'#174f3b',color:colors[0],lineColor:'#d6a73f',width:1.2,height:1.2,guideId,guideSource,guideName,guideMetadata,guideStep:1,drafts:guideSource&&guideId?{[guideId]:{shapes:[],source:guideSource,name:guideName}}:{},updatedAt:Date.now()};projectRecords.push(record);applyProject(record);persist(false);toast(guideId?`已新建「${name}」，从干净画布开始`:`已新建「${name}」，请选择线稿开始创作`);return record;
}
function openProject(id){if(id===activeProjectId)return;persist(false);const record=projectRecords.find(p=>p.id===id);if(record)applyProject(record);}
function selectLineart(id){
  const item=linearts.find(x=>x.id===id),draft=state.drafts[id];if(!item&&!draft)return;if(state.guideId===id)return;
  const name=draft?.name||item?.name||'共创线稿';if(state.shapes.length)createProject(`${name} · 新项目`,id,draft?.source||null,name);else{state.guideId=id;state.guideSource=item?null:(draft?.source||null);state.guideName=name;state.guideMetadata=null;state.guideStep=1;undoStack=[];redoStack=[];state.drafts=state.guideSource?{[id]:{source:state.guideSource,name,shapes:[]}}:{};renderAiProjectSources();setTool('brush');loadCurrentGuide();renderAll();syncGuideUi();persist(false);}
  toast(`当前项目使用「${name}」线稿`);
}
function renderCustomGuideCards(){const grid=$('#sketchGrid');grid.querySelectorAll('[data-custom-guide]').forEach(el=>el.remove());Object.entries(state.drafts).filter(([id,d])=>id.startsWith('ai-')&&d.source).forEach(([id,draft])=>{const card=document.createElement('button');card.className='sketch-card custom-guide-card';card.dataset.sketch=id;card.dataset.customGuide='true';card.innerHTML=`<img src="${draft.source}" alt=""><span><b>AI</b><small>${escapeHtml(draft.name||'共创线稿')}</small></span>`;card.addEventListener('click',()=>selectLineart(id));grid.append(card);});}
function activateCustomGuide(source,name,id=`ai-${Date.now()}`,metadata=null){createProject(`${name} · 新项目`,id,source,name,metadata);switchMode('templates');renderCustomGuideCards();loadCurrentGuide();syncGuideUi();setTool('brush');persist(false);toast('AI 线稿已进入全新的独立项目');}
function syncGuideUi(){const item=linearts.find(x=>x.id===state.guideId);$('#guideTitle').textContent=state.guideName||item?.name||'先选一款线稿';$('#guideProgress').textContent=state.guideId?`${state.guideStep} / 3`:'0 / 3';$('#startGuidanceBtn').disabled=!state.guideId;$('#autoCompleteGuideBtn').disabled=!state.guideId||!guideSkeleton;$$('#sketchGrid [data-sketch]').forEach(b=>b.classList.toggle('selected',b.dataset.sketch===state.guideId));$$('[data-guide-step]').forEach(b=>b.classList.toggle('active',Number(b.dataset.guideStep)===state.guideStep));const messages={1:'第 1 步：沿外轮廓描出主体。选择“画线”，顺着淡金引导线拖动。',2:'第 2 步：描出内部主要纹样。可分段落笔，线宽和高度都能调整。',3:'第 3 步：选择“填色”，点击闭合区域，再用珐琅色盘逐块配色。'};$('#guideInstruction').textContent=messages[state.guideStep]||messages[1];}
function setGuideStep(step){state.guideStep=step;$$('[data-guide-step]').forEach(b=>b.classList.toggle('active',Number(b.dataset.guideStep)===step));$('#guideProgress').textContent=state.guideId?`${step} / 3`:'0 / 3';syncGuideUi();if(step===3)setTool('fill');else setTool('brush');render2d();persist();}
function switchMode(mode){$$('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));$('#templateMode').classList.toggle('active',mode==='templates');$('#aiMode').classList.toggle('active',mode==='ai');}
function ensureGuideRegions(){
  if(guideLabels||!guideGray||!guideBounds)return !!guideLabels;
  const w=canvas.width,h=canvas.height,n=w*h;guideLabels=new Int32Array(n);guideMeta=[null];const queue=new Int32Array(n),minX=Math.max(1,guideBounds.x),maxX=Math.min(w-1,guideBounds.x+guideBounds.w),minY=Math.max(1,guideBounds.y),maxY=Math.min(h-1,guideBounds.y+guideBounds.h);let id=0;
  for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++){const start=y*w+x;if(guideLabels[start]||guideGray[start]<232)continue;id++;let head=0,tail=0,touches=false;queue[tail++]=start;guideLabels[start]=id;while(head<tail){const at=queue[head++],px=at%w,py=(at/w)|0;if(px<=minX+1||px>=maxX-2||py<=minY+1||py>=maxY-2)touches=true;const neighbors=[at-1,at+1,at-w,at+w];for(const next of neighbors){const nx=next%w,ny=(next/w)|0;if(nx<minX||nx>=maxX||ny<minY||ny>=maxY||guideLabels[next]||guideGray[next]<232)continue;guideLabels[next]=id;queue[tail++]=next;}}guideMeta[id]={area:tail,touches};}
  return true;
}
function regionContour(id){
  if(!ensureGuideRegions()||!guideMeta[id])return null;const w=canvas.width,h=canvas.height,edges=new Map();let edgeCount=0;
  const add=(a,b)=>{const key=`${a.x},${a.y}`;if(!edges.has(key))edges.set(key,[]);edges.get(key).push(b);edgeCount++;};
  const same=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&guideLabels[y*w+x]===id;
  for(let y=guideBounds.y;y<guideBounds.y+guideBounds.h;y++)for(let x=guideBounds.x;x<guideBounds.x+guideBounds.w;x++){if(guideLabels[y*w+x]!==id)continue;if(!same(x,y-1))add({x,y},{x:x+1,y});if(!same(x+1,y))add({x:x+1,y},{x:x+1,y:y+1});if(!same(x,y+1))add({x:x+1,y:y+1},{x,y:y+1});if(!same(x-1,y))add({x,y:y+1},{x,y});}
  if(!edgeCount)return null;const startKey=[...edges.keys()][0],start=startKey.split(',').map(Number);let current={x:start[0],y:start[1]},points=[current],guard=0;
  while(guard++<edgeCount+4){const list=edges.get(`${current.x},${current.y}`);if(!list?.length)break;current=list.pop();points.push(current);if(current.x===start[0]&&current.y===start[1])break;}
  if(points.length<4)return null;const simplified=simplifyContour(points,2.2);return simplified.length>=3?simplified:null;
}
function simplifyContour(points,tolerance){
  const last=points.length-1,keep=new Uint8Array(points.length),stack=[[0,last]];keep[0]=keep[last]=1;
  while(stack.length){const [a,b]=stack.pop();let max=tolerance,index=-1;for(let i=a+1;i<b;i++){const d=distanceToSegment(points[i],points[a],points[b]);if(d>max){max=d;index=i;}}if(index>=0){keep[index]=1;stack.push([a,index],[index,b]);}}
  let out=points.filter((_,i)=>keep[i]);if(out.length>900){const stride=Math.ceil(out.length/900);out=out.filter((_,i)=>i%stride===0);if(out.at(-1)!==out[0])out.push({...out[0]});}return out;
}
function fillGuideRegion(p){
  if(!state.guideId||!guideGray){toast('先从线稿库选择一款引导线稿');return;}
  if(!ensureGuideRegions()){toast('正在准备线稿填色区域');return;}
  const x=Math.floor(p.x),y=Math.floor(p.y),id=guideLabels[y*canvas.width+x],meta=guideMeta[id];if(!id||!meta){toast('请点击线稿内部的封闭区域');return;}
  const maxArea=guideBounds.w*guideBounds.h*.29;if(meta.touches||meta.area>maxArea){toast('这个区域没有完全闭合，请先用金线补齐边界');return;}
  const points=regionContour(id);if(!points){toast('该区域轮廓太复杂，可用“色块”工具手动圈选');return;}
  const existing=state.shapes.find(s=>s.sourceRegion&&s.guideId===state.guideId&&s.regionId===id);if(existing){pushUndo();existing.color=state.color;setSelection(existing);renderAll();persist();toast('已更新这个珐琅区域的颜色');return;}
  pushUndo();const shape={id:crypto.randomUUID(),type:'area',points,color:state.color,width:state.width,height:state.height,sourceRegion:true,regionId:id,guideId:state.guideId};state.shapes.push(shape);setSelection(shape);renderAll();persist();toast('已填充这块珐琅区域；还可继续换色或调整凸起');
}
function createBase3d(){
  if(baseMesh){productRoot.remove(baseMesh);baseMesh.geometry.dispose();baseMesh.material.dispose();}
  const geo=new THREE.ExtrudeGeometry(roundedShape(.068,.082,.008),{depth:.0032,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.0007,bevelThickness:.00065,curveSegments:20});
  const mat=colorMaterial(state.base);baseMesh=new THREE.Mesh(geo,mat);baseMesh.name='珐琅底坯';baseMesh.position.z=-.0016;baseMesh.castShadow=true;baseMesh.receiveShadow=true;productRoot.add(baseMesh);
  const outlinePts=[];const s=roundedShape(.0668,.0808,.0075);for(const curve of s.getPoints(12))outlinePts.push(new THREE.Vector3(curve.x,curve.y,.0016));outlinePts.push(outlinePts[0].clone());
  const rim=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outlinePts),120,.00046,8,false),goldMaterial);rim.name='鎏金包边';rim.castShadow=true;productRoot.add(rim);
  const magnetMat=new THREE.MeshStandardMaterial({color:0x252925,metalness:.08,roughness:.75});
  for(const x of [-.017,.017]){const magnet=new THREE.Mesh(new THREE.CylinderGeometry(.005,.005,.0013,32),magnetMat);magnet.rotation.x=Math.PI/2;magnet.position.set(x,0,-.003);magnet.name='背部磁铁';productRoot.add(magnet);}
}
function addTube(shape){
  const pts=transformedPoints(shape).map(mmPoint);if(pts.length<2)return null;const path=new THREE.CatmullRomCurve3(pts),radius=Math.max(.00008,shape.width/1000*.30),relief=Math.max(.0004,Math.min(.0032,(shape.height||state.height)/1000));const material=new THREE.MeshPhysicalMaterial({color:shape.color||'#d6a73f',metalness:.64,roughness:.25,clearcoat:.28,clearcoatRoughness:.22});
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(path,Math.max(20,pts.length*4),radius,8,false),material);mesh.position.z=.0019+relief/2;mesh.scale.z=(relief/2)/radius;mesh.name='鎏金线条';mesh.userData.shapeId=shape.id;mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
function addArea(shape){
  if(shape.points.length<3)return null;const sh=new THREE.Shape();const pts=transformedPoints(shape).map(mmPoint);sh.moveTo(pts[0].x,pts[0].y);pts.slice(1).forEach(p=>sh.lineTo(p.x,p.y));sh.closePath();
  const h=Math.max(.00018,(shape.height||state.height)/1000);const geo=new THREE.ExtrudeGeometry(sh,{depth:h,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.00014,bevelThickness:.00012,curveSegments:8});
  const mesh=new THREE.Mesh(geo,colorMaterial(shape.color));mesh.position.z=.00165;mesh.name='珐琅填色区';mesh.userData.shapeId=shape.id;mesh.castShadow=true;mesh.receiveShadow=true;
  if(!shape.sourceRegion){const edgePts=pts.map(p=>new THREE.Vector3(p.x,p.y,.00165+h+.00014));edgePts.push(edgePts[0].clone());const edge=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts),Math.max(24,pts.length*3),.00036,7,false),goldMaterial);edge.name='珐琅隔线';edge.userData.shapeId=shape.id;edge.castShadow=true;mesh.userData.edge=edge;}return mesh;
}
function addText(shape){
  const c=document.createElement('canvas');c.width=800;c.height=180;const g=c.getContext('2d');g.font='700 94px "Microsoft YaHei",serif';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.strokeStyle='#835b23';g.lineWidth=9;g.strokeText(shape.text,400,91);g.fillStyle='#f1ce71';g.fillText(shape.text,400,91);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false});const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.044,.0099),material);const p=mmPoint(shape.points[0]);mesh.position.set(p.x,p.y,.004);mesh.rotation.z=shape.rotation||0;mesh.scale.setScalar(shape.scale||1);mesh.name='铭文';mesh.userData.shapeId=shape.id;mesh.userData.texture=texture;return mesh;
}
function rebuild3d(){
  productRoot.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&o.material!==goldMaterial){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}if(o.userData.texture)o.userData.texture.dispose();});
  scene.remove(productRoot);productRoot=new THREE.Group();productRoot.name='Editable fridge magnet';scene.add(productRoot);baseMesh=null;createBase3d();
  state.shapes.filter(shape=>!shape.hidden).forEach(shape=>{let obj;if(shape.type==='stroke')obj=addTube(shape);if(shape.type==='completion')transformedPaths(shape).forEach(points=>{if(points.length>1)productRoot.add(addTube({...shape,type:'stroke',points,scale:1,rotation:0}));});if(shape.type==='area')obj=addArea(shape);if(shape.type==='text')obj=addText(shape);if(obj){productRoot.add(obj);if(obj.userData.edge)productRoot.add(obj.userData.edge);}});
}
function pointerPosition(event){const r=canvas.getBoundingClientRect();return{x:(event.clientX-r.left)/r.width*canvas.width,y:(event.clientY-r.top)/r.height*canvas.height};}
function thinGuideLines(gray,bounds){
  const w=canvas.width,h=canvas.height,mask=new Uint8Array(w*h),deleted=[];for(let y=bounds.y;y<bounds.y+bounds.h;y++)for(let x=bounds.x;x<bounds.x+bounds.w;x++){const i=y*w+x;if(gray[i]<185)mask[i]=1;}
  for(let iteration=0;iteration<24;iteration++){let changed=false;for(let phase=0;phase<2;phase++){deleted.length=0;for(let y=bounds.y+1;y<bounds.y+bounds.h-1;y++)for(let x=bounds.x+1;x<bounds.x+bounds.w-1;x++){const i=y*w+x;if(!mask[i])continue;const p2=mask[i-w],p3=mask[i-w+1],p4=mask[i+1],p5=mask[i+w+1],p6=mask[i+w],p7=mask[i+w-1],p8=mask[i-1],p9=mask[i-w-1],n=p2+p3+p4+p5+p6+p7+p8+p9;if(n<2||n>6)continue;const ring=[p2,p3,p4,p5,p6,p7,p8,p9,p2];let transitions=0;for(let k=0;k<8;k++)if(!ring[k]&&ring[k+1])transitions++;if(transitions!==1)continue;if(phase===0?(p2*p4*p6||p4*p6*p8):(p2*p4*p8||p2*p6*p8))continue;deleted.push(i);}if(deleted.length){changed=true;for(const i of deleted)mask[i]=0;}}if(!changed)break;}
  return mask;
}
function traceSkeletonPaths(mask,bounds){
  const w=canvas.width,h=canvas.height,total=w*h,degree=new Uint8Array(total),inside=i=>{const x=i%w,y=(i/w)|0;return x>=bounds.x&&x<bounds.x+bounds.w&&y>=bounds.y&&y<bounds.y+bounds.h;};
  function neighbors(i){const x=i%w,y=(i/w)|0,out=[];for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){if(!ox&&!oy)continue;const nx=x+ox,ny=y+oy;if(nx<bounds.x||nx>=bounds.x+bounds.w||ny<bounds.y||ny>=bounds.y+bounds.h)continue;const j=ny*w+nx;if(!mask[j])continue;if(ox&&oy&&(mask[y*w+nx]||mask[ny*w+x]))continue;out.push(j);}return out;}
  for(let y=bounds.y;y<bounds.y+bounds.h;y++)for(let x=bounds.x;x<bounds.x+bounds.w;x++){const i=y*w+x;if(mask[i])degree[i]=neighbors(i).length;}
  const used=new Set(),paths=[],key=(a,b)=>a<b?a*total+b:b*total+a;
  function walk(start,next){const points=[{x:start%w,y:(start/w)|0}];let previous=start,current=next,guard=0;used.add(key(previous,current));while(guard++<total){points.push({x:current%w,y:(current/w)|0});if(current===start)break;if(degree[current]!==2)break;const options=neighbors(current).filter(n=>n!==previous&&!used.has(key(current,n)));if(!options.length)break;const following=options[0];used.add(key(current,following));previous=current;current=following;}let length=0;for(let i=1;i<points.length;i++)length+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);if(length>=4){const smoothed=smoothStroke(points);if(smoothed.length>1)paths.push(smoothed);}}
  for(let y=bounds.y;y<bounds.y+bounds.h;y++)for(let x=bounds.x;x<bounds.x+bounds.w;x++){const i=y*w+x;if(!mask[i]||degree[i]===2)continue;for(const next of neighbors(i))if(!used.has(key(i,next)))walk(i,next);}
  for(let y=bounds.y;y<bounds.y+bounds.h;y++)for(let x=bounds.x;x<bounds.x+bounds.w;x++){const i=y*w+x;if(!mask[i])continue;for(const next of neighbors(i))if(!used.has(key(i,next)))walk(i,next);}
  return paths;
}
function completeRemainingGuide(){
  if(!state.guideId||!guideSkeleton||!guideBounds){toast('先选择一款线稿并等待引导线载入');return;}
  const cover=document.createElement('canvas');cover.width=canvas.width;cover.height=canvas.height;const g=cover.getContext('2d',{willReadFrequently:true});g.strokeStyle='#fff';g.lineCap='round';g.lineJoin='round';
  for(const shape of state.shapes){if(shape.hidden||shape.guideId!==state.guideId)continue;const paths=shape.type==='completion'?transformedPaths(shape):shape.type==='stroke'?[transformedPoints(shape)]:[];g.lineWidth=Math.max(9,(shape.width||state.width)/68*540+8);for(const path of paths){if(path.length<2)continue;g.beginPath();g.moveTo(path[0].x,path[0].y);for(let i=1;i<path.length;i++)g.lineTo(path[i].x,path[i].y);g.stroke();}}
  const pixels=g.getImageData(0,0,canvas.width,canvas.height).data,remaining=new Uint8Array(guideSkeleton.length);let remainingCount=0;for(let i=0;i<remaining.length;i++)if(guideSkeleton[i]&&pixels[i*4+3]<128){remaining[i]=1;remainingCount++;}
  if(!remainingCount){toast('线稿已经描完，没有需要补绘的部分');return;}
  const paths=traceSkeletonPaths(remaining,guideBounds);if(!paths.length){toast('剩余线稿太零散，无法自动生成连续补绘');return;}
  pushUndo();const shape={id:crypto.randomUUID(),type:'completion',paths,points:paths.flat(),color:state.lineColor,width:state.width,height:state.height,guideId:state.guideId,scale:1,rotation:0};state.shapes.push(shape);setSelection(shape);renderAll();persist();toast(`已补完 ${paths.length} 段剩余勾勒，可撤销或继续调整`);
}
function snapToGuide(p,radius=18,previous=null,previousRaw=null){
  if(!guideSkeleton||!guideBounds)return null;const w=canvas.width,minX=Math.max(guideBounds.x,Math.floor(p.x-radius)),maxX=Math.min(guideBounds.x+guideBounds.w-1,Math.ceil(p.x+radius)),minY=Math.max(guideBounds.y,Math.floor(p.y-radius)),maxY=Math.min(guideBounds.y+guideBounds.h-1,Math.ceil(p.y+radius));let best=null,bestScore=radius*radius*2.5;const delta=previousRaw?{x:p.x-previousRaw.x,y:p.y-previousRaw.y}:{x:0,y:0},predicted=previous?{x:previous.x+delta.x,y:previous.y+delta.y}:null;
  for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){if(!guideSkeleton[y*w+x])continue;const dx=x-p.x,dy=y-p.y,d=dx*dx+dy*dy;if(d>radius*radius)continue;const px=predicted?x-predicted.x:0,py=predicted?y-predicted.y:0,score=d+(predicted?(px*px+py*py)*1.15:0);if(score<bestScore){bestScore=score;best={x,y};}}
  return best;
}
function nearestSkeletonPoint(p,radius=28){if(!guideSkeleton||!guideBounds)return null;const w=canvas.width,minX=Math.max(guideBounds.x,Math.floor(p.x-radius)),maxX=Math.min(guideBounds.x+guideBounds.w-1,Math.ceil(p.x+radius)),minY=Math.max(guideBounds.y,Math.floor(p.y-radius)),maxY=Math.min(guideBounds.y+guideBounds.h-1,Math.ceil(p.y+radius));let best=null,bestD=radius*radius;for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){if(!guideSkeleton[y*w+x])continue;const dx=x-p.x,dy=y-p.y,d=dx*dx+dy*dy;if(d<bestD){bestD=d;best={x,y,index:y*w+x};}}return best;}
function heapPush(heap,item){let i=heap.length;heap.push(item);while(i){const parent=(i-1)>>1;if(heap[parent].f<=item.f)break;heap[i]=heap[parent];i=parent;}heap[i]=item;}
function heapPop(heap){const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(true){const left=i*2+1,right=left+1;if(left>=heap.length)break;let child=right<heap.length&&heap[right].f<heap[left].f?right:left;if(heap[child].f>=last.f)break;heap[i]=heap[child];i=child;}heap[i]=last;}return first;}
function distanceToTrail(p,trail){let best=Infinity,last=0;for(let i=5;i<trail.length;i+=5){best=Math.min(best,distanceToSegment(p,trail[last],trail[i]));last=i;}if(trail.length>1)best=Math.min(best,distanceToSegment(p,trail[last],trail.at(-1)));return best;}
function routeAlongGuide(trail){
  if(!guideSkeleton||trail.length<2)return null;const start=nearestSkeletonPoint(trail[0]),end=nearestSkeletonPoint(trail.at(-1));if(!start||!end)return null;if(start.index===end.index)return [start,end];const w=canvas.width,total=w*canvas.height,cost=new Float32Array(total),parent=new Int32Array(total),closed=new Uint8Array(total);cost.fill(Infinity);parent.fill(-1);const heap=[];cost[start.index]=0;const heuristic=i=>{const x=i%w,y=(i/w)|0;return Math.hypot(x-end.x,y-end.y);};heapPush(heap,{index:start.index,f:heuristic(start.index)});let visits=0;
  while(heap.length&&visits++<50000){const current=heapPop(heap),at=current.index;if(closed[at])continue;if(at===end.index)break;closed[at]=1;const x=at%w,y=(at/w)|0;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){if(!ox&&!oy)continue;const nx=x+ox,ny=y+oy;if(nx<guideBounds.x||nx>=guideBounds.x+guideBounds.w||ny<guideBounds.y||ny>=guideBounds.y+guideBounds.h)continue;const next=ny*w+nx;if(!guideSkeleton[next]||closed[next])continue;const deviation=distanceToTrail({x:nx,y:ny},trail),step=ox&&oy?1.414:1,trial=cost[at]+step+Math.min(deviation,24)*.11;if(trial<cost[next]){cost[next]=trial;parent[next]=at;heapPush(heap,{index:next,f:trial+heuristic(next)});}}}
  if(parent[end.index]<0)return null;const route=[];let at=end.index,guard=0;while(at>=0&&guard++<total){route.push({x:at%w,y:(at/w)|0});if(at===start.index)break;at=parent[at];}if(route.at(-1)?.x!==start.x||route.at(-1)?.y!==start.y)return null;return route.reverse();
}
function smoothStroke(points){
  if(points.length<4)return points;const filtered=points.map((p,i)=>{if(i<3||i>=points.length-3)return p;let x=0,y=0,total=0;for(let k=-3;k<=3;k++){const weight=4-Math.abs(k);x+=points[i+k].x*weight;y+=points[i+k].y*weight;total+=weight;}return{x:x/total,y:y/total};});const result=[filtered[0]],spacing=2.2;let travelled=0,nextDistance=spacing;for(let i=1;i<filtered.length;i++){const a=filtered[i-1],b=filtered[i],length=Math.hypot(b.x-a.x,b.y-a.y);if(length<.05)continue;while(nextDistance<travelled+length){const t=(nextDistance-travelled)/length;result.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});nextDistance+=spacing;}travelled+=length;}if(Math.hypot(result.at(-1).x-filtered.at(-1).x,result.at(-1).y-filtered.at(-1).y)>.1)result.push(filtered.at(-1));return result;
}
function insideBase(p){return p.x>=BOUNDS.x+18&&p.x<=BOUNDS.x+BOUNDS.w-18&&p.y>=BOUNDS.y+18&&p.y<=BOUNDS.y+BOUNDS.h-18;}
function distanceToSegment(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(!l)return Math.hypot(p.x-a.x,p.y-a.y);const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l));return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy));}
function inPolygon(p,points){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))inside=!inside;}return inside;}
function hitTest(p){for(let i=state.shapes.length-1;i>=0;i--){const s=state.shapes[i],paths=s.type==='completion'?transformedPaths(s):[transformedPoints(s)],pts=paths.flat();if(s.type==='text'&&Math.abs(p.x-s.points[0].x)<85*(s.scale||1)&&Math.abs(p.y-s.points[0].y)<30*(s.scale||1))return s;if(s.type==='area'&&inPolygon(p,pts))return s;for(const path of paths)for(let j=1;j<path.length;j++)if(distanceToSegment(p,path[j-1],path[j])<Math.max(12,s.width*3))return s;}return null;}
function transformedPoints(shape){
  if(shape.type==='text'||(!shape.scale&&!shape.rotation))return shape.points;
  const unique=shape.type==='area'&&shape.points.length>1&&Math.hypot(shape.points[0].x-shape.points.at(-1).x,shape.points[0].y-shape.points.at(-1).y)<1?shape.points.slice(0,-1):shape.points;
  const cx=unique.reduce((n,p)=>n+p.x,0)/unique.length,cy=unique.reduce((n,p)=>n+p.y,0)/unique.length,scale=shape.scale||1,angle=shape.rotation||0;
  const moved=shape.points.map(p=>{const x=(p.x-cx)*scale,y=(p.y-cy)*scale;return{x:cx+x*Math.cos(angle)-y*Math.sin(angle),y:cy+x*Math.sin(angle)+y*Math.cos(angle)};});return moved;
}
function transformedPaths(shape){const center=shape.points.reduce((a,p)=>({x:a.x+p.x/shape.points.length,y:a.y+p.y/shape.points.length}),{x:0,y:0}),scale=shape.scale||1,angle=shape.rotation||0;return shape.paths.map(path=>path.map(p=>{const x=(p.x-center.x)*scale,y=(p.y-center.y)*scale;return{x:center.x+x*Math.cos(angle)-y*Math.sin(angle),y:center.y+x*Math.sin(angle)+y*Math.cos(angle)};}));}
function moveShape(shape,dx,dy){if(shape.type==='completion'){shape.points=shape.points.map(p=>({x:p.x+dx,y:p.y+dy}));shape.paths=shape.paths.map(path=>path.map(p=>({x:p.x+dx,y:p.y+dy})));}else shape.points=shape.points.map(p=>({x:p.x+dx,y:p.y+dy}));}
function setSelection(shape){selectedId=shape?.id||null;$('#emptyInspector').classList.toggle('hidden',!!shape);$('#selectedInspector').classList.toggle('hidden',!shape);if(shape){$('#selectedKind').textContent=shape.type==='area'?'珐琅区域':shape.type==='text'?'铭文':shape.type==='completion'?'自动补完金线':'凸起金线';$('#selectedColor').value=shape.color||'#d6a73f';$('#scaleSlider').value=shape.scale||1;$('#rotationSlider').value=Math.round((shape.rotation||0)*180/Math.PI);$('#selectedHeight').value=shape.height||state.height;if(shape.type==='stroke'||shape.type==='completion'){$('#widthSlider').value=shape.width;$('#brushReadout').textContent=`${Number(shape.width).toFixed(2)} mm`;}if(shape.type==='stroke'||shape.type==='completion'||shape.type==='area'){state.height=shape.height||state.height;$('#heightSlider').value=state.height;$('#heightReadout').textContent=`${Number(state.height).toFixed(1)} mm`;}}syncPaletteUi();render2d();}
function syncCount(){const n=state.shapes.length;$('#shapeCount').textContent=`${n} 个设计元素`;$('#layerCount').textContent=`${n} 项`;$('#statusText').textContent=n?`已有 ${n} 个可编辑元素 · 选中笔画可精修`:state.guideId?`${state.guideName}已载入，可按步骤描线和填色`:'先选一款线稿，或进入 AI 共创';renderLayers();}
function escapeHtml(value){return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');}
function renderLayers(){const root=$('#designLayers');if(!root)return;if(!state.shapes.length){root.innerHTML='<div class="layer-empty">描线、填色或添加铭文后，元素会在这里分层显示。</div>';return;}root.innerHTML=[...state.shapes].reverse().map((s,i)=>`<div class="design-layer ${s.id===selectedId?'selected':''} ${s.hidden?'is-hidden':''}" data-layer-id="${s.id}"><button class="layer-select"><i style="--layer-color:${s.color||'#d6a73f'}">${s.type==='text'?'文':s.type==='area'?'▧':'〰'}</i><span><b>${escapeHtml(s.type==='text'?s.text:s.type==='area'?'珐琅色区':s.type==='completion'?'自动补完金线':'金属线条')}</b><small>${s.type==='completion'?`${s.paths.length} 段连续路径`:`图层 ${String(state.shapes.length-i).padStart(2,'0')}`}</small></span></button><button class="layer-eye" title="显示/隐藏">${s.hidden?'◌':'◉'}</button></div>`).join('');root.querySelectorAll('.design-layer').forEach(row=>{const id=row.dataset.layerId;row.querySelector('.layer-select').addEventListener('click',()=>setSelection(state.shapes.find(s=>s.id===id)));row.querySelector('.layer-eye').addEventListener('click',()=>{const s=state.shapes.find(x=>x.id===id);if(s){pushUndo();s.hidden=!s.hidden;renderAll();persist();}});});}
function setTool(name){state.tool=name;$$('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===name));stage.classList.toggle('drawing',name==='brush'||name==='area');stage.classList.toggle('tool-select',name==='select');const labels={select:'点击选中，拖动可移动',brush:'粗略沿线描一遍，松开后自动校正成连续中线',area:'拖出并闭合一块自定义珐琅区',fill:'点击线稿中闭合的区域填色',text:'点击画布放置铭文',eraser:'点击笔画或色块即可擦除'};$('#interactionHint').textContent=`${labels[name]} · 滚轮缩放画布`;$('#cursorHint').textContent=name==='area'?'拖出一个闭合珐琅色区':name==='brush'?'描个大致轨迹，停笔后自动变顺并贴合':name==='fill'?'点击一个封闭的白色区域填珐琅':'';syncPaletteUi();}
function snapshot(){return JSON.stringify({shapes:state.shapes,base:state.base,color:state.color,lineColor:state.lineColor,width:state.width,height:state.height,guideId:state.guideId,guideSource:state.guideSource,guideName:state.guideName,guideMetadata:state.guideMetadata||null,guideStep:state.guideStep,drafts:state.drafts});}
function pushUndo(){undoStack.push(snapshot());if(undoStack.length>80)undoStack.shift();redoStack=[];}
function applySnapshot(raw){const v=JSON.parse(raw);state.shapes=v.shapes||[];state.base=v.base||state.base;state.color=v.color||state.color;state.lineColor=v.lineColor||state.lineColor;state.width=v.width||state.width;state.height=v.height||state.height;state.guideId=v.guideId||null;state.guideSource=v.guideSource||null;state.guideName=v.guideName||'';state.guideMetadata=v.guideMetadata||null;state.guideStep=v.guideStep||1;state.drafts=v.drafts||{};setSelection(null);loadCurrentGuide();renderAll();persist(false);}
function undo(){if(!undoStack.length){toast('已经到达最早一步');return;}redoStack.push(snapshot());applySnapshot(undoStack.pop());toast('已撤销');}
function redo(){if(!redoStack.length){toast('没有可重做的操作');return;}undoStack.push(snapshot());applySnapshot(redoStack.pop());toast('已恢复下一步');}
function persist(show=false){try{if(!activeProjectId)return;const project={id:activeProjectId,name:$('#projectName').value.trim()||'未命名项目',updatedAt:Date.now(),...JSON.parse(snapshot())},index=projectRecords.findIndex(p=>p.id===activeProjectId);if(index>=0)projectRecords[index]=project;else projectRecords.push(project);localStorage.setItem(STORAGE_KEY,JSON.stringify({activeId:activeProjectId,projects:projectRecords}));const picker=$('#projectPicker');if(picker.options.length!==projectRecords.length)syncProjectPicker();else{const option=[...picker.options].find(o=>o.value===activeProjectId);if(option)option.textContent=project.name;}$('#saveState').textContent='已自动保存';if(show)toast('项目已保存到此设备');}catch{if(show)toast('浏览器存储空间不足，可导出设计文件备份');}}
function renderAll(){render2d();rebuild3d();syncCount();}
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300);}

canvas.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;const p=pointerPosition(event);if(!insideBase(p)){setSelection(null);return;}canvas.setPointerCapture(event.pointerId);
  if(state.tool==='eraser'){const hit=hitTest(p);if(hit){pushUndo();state.shapes=state.shapes.filter(s=>s.id!==hit.id);setSelection(null);renderAll();persist();toast('笔画已擦除');}return;}
  if(state.tool==='fill'){fillGuideRegion(p);return;}
  if(state.tool==='text'){showTextModal(p);return;}
  if(state.tool==='select'){
    const hit=hitTest(p);setSelection(hit);if(hit){pushUndo();drag={shape:hit,last:p};}return;
  }
  pushUndo();const isStroke=state.tool==='brush',snappedStart=isStroke?snapToGuide(p):null,start=snappedStart||p;drawing={id:crypto.randomUUID(),type:isStroke?'stroke':'area',points:[start],rawTrail:isStroke?[p]:null,rawLast:p,snapLast:snappedStart,snapMiss:0,color:state.tool==='area'?state.color:state.lineColor,width:state.width,height:state.height};render2d();
});
canvas.addEventListener('pointermove',event=>{
  const p=pointerPosition(event);
  if(drawing){const rawLast=drawing.rawLast||drawing.points.at(-1),distance=Math.hypot(p.x-rawLast.x,p.y-rawLast.y),steps=Math.max(1,Math.ceil(distance/2));let changed=false,previousRaw=rawLast;for(let i=1;i<=steps;i++){const t=i/steps,raw={x:rawLast.x+(p.x-rawLast.x)*t,y:rawLast.y+(p.y-rawLast.y)*t};if(drawing.rawTrail)drawing.rawTrail.push(raw);let point=raw;if(drawing.type==='stroke'){const snapped=snapToGuide(raw,18,drawing.snapLast,previousRaw);if(snapped){point=snapped;drawing.snapLast=snapped;drawing.snapMiss=0;}else if(drawing.snapLast&&drawing.snapMiss<8){const dx=raw.x-previousRaw.x,dy=raw.y-previousRaw.y;point={x:drawing.snapLast.x+dx,y:drawing.snapLast.y+dy};drawing.snapLast=point;drawing.snapMiss+=Math.hypot(dx,dy);}else{drawing.snapLast=null;drawing.snapMiss=0;}}const last=drawing.points.at(-1);if(Math.hypot(last.x-point.x,last.y-point.y)>1.2){drawing.points.push(point);changed=true;}previousRaw=raw;}drawing.rawLast=p;if(changed)render2d();return;}
  if(drag){const dx=p.x-drag.last.x,dy=p.y-drag.last.y;moveShape(drag.shape,dx,dy);drag.last=p;render2d();}
});
function pointLineDistance(p,a,b){return distanceToSegment(p,a,b);}
function strokeOverlapRatio(a,b){if(a.length<2||b.length<2)return 0;let near=0;for(let i=0;i<a.length;i+=2){let best=Infinity;for(let j=1;j<b.length;j++)best=Math.min(best,pointLineDistance(a[i],b[j-1],b[j]));if(best<3.4)near++;}return near/Math.ceil(a.length/2);}
function commitStroke(shape){
  const route=shape.rawTrail&&guideSkeleton?routeAlongGuide(shape.rawTrail):null,usedGuideRoute=!!(route&&route.length>2);if(usedGuideRoute)shape.points=route;shape.points=smoothStroke(shape.points);delete shape.rawTrail;delete shape.rawLast;delete shape.snapLast;delete shape.snapMiss;shape.guideId=guideSkeleton?state.guideId:null;
  const related=shape.guideId?state.shapes.filter(s=>s.type==='stroke'&&s.guideId===shape.guideId):[];
  for(const old of related){if(strokeOverlapRatio(shape.points,old.points)>.42){undoStack.pop();toast('这段金线与已有笔画重叠，已避免重复加厚');return false;}}
  for(const old of related){const p=old.points,q=shape.points,near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<9;let joined=null;if(near(p.at(-1),q[0]))joined=[...p,...q.slice(1)];else if(near(p.at(-1),q.at(-1)))joined=[...p,...q.slice(0,-1).reverse()];else if(near(p[0],q.at(-1)))joined=[...q,...p.slice(1)];else if(near(p[0],q[0]))joined=[...q.slice().reverse(),...p.slice(1)];if(joined){old.points=smoothStroke(joined);setSelection(old);renderAll();persist();toast('相连金线已自动接续为一条流畅笔画');return true;}}
  state.shapes.push(shape);setSelection(shape);renderAll();persist();toast(usedGuideRoute?'已沿中线重建连续曲线，并生成浮雕':'已平滑笔迹；贴线稿描画可让曲线进一步校正');return true;
}
function finishPointer(){if(drawing){if(drawing.type==='area'&&drawing.points.length>=4){const first=drawing.points[0],last=drawing.points.at(-1);if(Math.hypot(first.x-last.x,first.y-last.y)>8)drawing.points.push({...first});else drawing.points[drawing.points.length-1]={...first};state.shapes.push(drawing);setSelection(drawing);renderAll();persist();toast('珐琅色区已立体化');}else if(drawing.type==='stroke'&&drawing.points.length>=2){commitStroke(drawing);}else{redoStack=[];undoStack.pop();}drawing=null;render2d();}if(drag){drag=null;rebuild3d();persist();}syncCount();}
canvas.addEventListener('pointerup',finishPointer);canvas.addEventListener('pointercancel',finishPointer);
canvas.addEventListener('wheel',event=>{event.preventDefault();state.zoom=THREE.MathUtils.clamp(state.zoom+(event.deltaY<0?.05:-.05),.72,1.45);updateZoom();},{passive:false});

function showTextModal(pos){$('#textModal').classList.remove('hidden');$('#textValue').value='';$('#textValue').focus();$('#textForm').onsubmit=event=>{event.preventDefault();const value=$('#textValue').value.trim();if(!value){toast('先输入铭文内容');return;}pushUndo();const s={id:crypto.randomUUID(),type:'text',text:value,points:[pos],color:'#f2d478',scale:1,rotation:0,height:.8};state.shapes.push(s);$('#textModal').classList.add('hidden');setSelection(s);renderAll();persist();toast('铭文已加入，可拖动调整位置');};}
$('#closeTextModal').addEventListener('click',()=>$('#textModal').classList.add('hidden'));$('#cancelText').addEventListener('click',()=>$('#textModal').classList.add('hidden'));

$$('[data-tool]').forEach(button=>button.addEventListener('click',()=>setTool(button.dataset.tool)));
function paletteColor(){const active=state.shapes.find(s=>s.id===selectedId);if(state.tool==='brush')return state.lineColor;if(state.tool==='select'&&active)return active.color||state.color;return state.color;}
function syncPaletteUi(){const title=$('#paletteTitle'),hint=$('#paletteHint');if(!title||!hint)return;const active=state.shapes.find(s=>s.id===selectedId);if(state.tool==='brush'){title.textContent='金线颜色';hint.textContent='选色后继续描线';}else if(state.tool==='select'&&active){title.textContent='选中部件颜色';hint.textContent='点击色块直接改色';}else{title.textContent='珐琅填充色';hint.textContent='选择后点击区域填色';}const color=paletteColor();$('#customColor').value=color;$$('.swatch').forEach(button=>button.classList.toggle('selected',button.dataset.color.toLowerCase()===color.toLowerCase()));}
function applyPaletteColor(hex){const active=state.shapes.find(s=>s.id===selectedId);if(state.tool==='brush')state.lineColor=hex;else if(state.tool==='select'&&active){if(active.color!==hex){pushUndo();active.color=hex;renderAll();persist();}}else state.color=hex;syncPaletteUi();if(state.tool!=='select')persist(false);}
$$('.swatch').forEach(button=>button.addEventListener('click',()=>{applyPaletteColor(button.dataset.color);$$('.swatch').forEach(b=>b.classList.toggle('selected',b===button));$('#customColor').value=button.dataset.color;}));
$('#customColor').addEventListener('input',event=>{applyPaletteColor(event.target.value);$$('.swatch').forEach(b=>b.classList.remove('selected'));});
$('#widthSlider').addEventListener('pointerdown',pushUndo);$('#widthSlider').addEventListener('input',event=>{state.width=Number(event.target.value);$('#brushReadout').textContent=`${state.width.toFixed(2)} mm`;const shape=state.shapes.find(s=>s.id===selectedId);if(shape&&(shape.type==='stroke'||shape.type==='completion')){shape.width=state.width;renderAll();persist(false);}else persist(false);});
$('#heightSlider').addEventListener('pointerdown',pushUndo);$('#heightSlider').addEventListener('input',event=>{state.height=Number(event.target.value);$('#heightReadout').textContent=`${state.height.toFixed(1)} mm`;const shape=state.shapes.find(s=>s.id===selectedId);if(shape&&(shape.type==='stroke'||shape.type==='completion'||shape.type==='area')){shape.height=state.height;renderAll();}persist(false);});
$$('.base-choice').forEach(button=>button.addEventListener('click',()=>{pushUndo();state.base=button.dataset.base;$$('.base-choice').forEach(b=>b.classList.toggle('active',b===button));renderAll();persist();}));
$('#selectedColor').addEventListener('input',event=>{const s=state.shapes.find(x=>x.id===selectedId);if(s){s.color=event.target.value;renderAll();persist();}});
$('#scaleSlider').addEventListener('input',event=>{const s=state.shapes.find(x=>x.id===selectedId);if(s){s.scale=Number(event.target.value);renderAll();persist();}});
$('#rotationSlider').addEventListener('input',event=>{const s=state.shapes.find(x=>x.id===selectedId);if(s){s.rotation=Number(event.target.value)*Math.PI/180;renderAll();persist();}});
$('#selectedHeight').addEventListener('input',event=>{const s=state.shapes.find(x=>x.id===selectedId);if(s){s.height=Number(event.target.value);state.height=s.height;$('#heightSlider').value=s.height;$('#heightReadout').textContent=`${s.height.toFixed(1)} mm`;renderAll();persist();}});
['#selectedColor','#scaleSlider','#rotationSlider','#selectedHeight'].forEach(selector=>$(selector).addEventListener('pointerdown',pushUndo));
$('#deleteSelected').addEventListener('click',()=>{if(!selectedId)return;pushUndo();state.shapes=state.shapes.filter(s=>s.id!==selectedId);setSelection(null);renderAll();persist();});
$('#duplicateBtn').addEventListener('click',duplicateSelected);
function duplicateSelected(){const source=state.shapes.find(s=>s.id===selectedId);if(!source)return;pushUndo();const copy=structuredClone(source);copy.id=crypto.randomUUID();moveShape(copy,22,22);state.shapes.push(copy);setSelection(copy);renderAll();persist();toast('已复制设计部件');}

function setView(view){state.view=view;$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));stage.classList.toggle('view-3d',view==='3d');$('.stage-wrap').classList.toggle('view-3d-active',view==='3d');$('#stageMode').textContent=view==='3d'?'3D · 浮雕材质预览':'2D · 正视设计';$('#interactionHint').textContent=view==='3d'?'拖拽旋转模型 · 滚轮缩放 · 点击部件后在属性面板精修':'直接在底坯上绘制 · 选择部件可移动、缩放和改色';if(view==='3d')rebuild3d();resizeRenderer();}
$$('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
$('#view3dBtn').addEventListener('click',()=>setView('3d'));
$('#centerBtn').addEventListener('click',()=>{state.zoom=1;updateZoom();controls.reset();});
$('#zoomIn').addEventListener('click',()=>{state.zoom=THREE.MathUtils.clamp(state.zoom+.1,.72,1.45);updateZoom();});$('#zoomOut').addEventListener('click',()=>{state.zoom=THREE.MathUtils.clamp(state.zoom-.1,.72,1.45);updateZoom();});
function updateZoom(){$('#zoomReadout').textContent=`${Math.round(state.zoom*100)}%`;if(state.view==='2d')canvas.style.transform=`scale(${state.zoom})`;else{camera.zoom=state.zoom;camera.updateProjectionMatrix();}}
$('#gridBtn').addEventListener('click',event=>{state.grid=!state.grid;event.currentTarget.classList.toggle('active',state.grid);$('.stage-wrap').classList.toggle('no-grid',!state.grid);});
$('#referenceBtn').addEventListener('click',()=>$('#aiLineartFile').click());$('#aiLineartFile').addEventListener('change',event=>{const file=event.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const max=1400,scale=Math.min(1,max/Math.max(image.width,image.height)),tmp=document.createElement('canvas');tmp.width=Math.round(image.width*scale);tmp.height=Math.round(image.height*scale);const c=tmp.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,tmp.width,tmp.height);c.drawImage(image,0,0,tmp.width,tmp.height);activateCustomGuide(tmp.toDataURL('image/png'),file.name.replace(/\.[^.]+$/,'')||'AI 共创线稿');};image.onerror=()=>toast('无法读取这张线稿，请使用 PNG、JPG 或 SVG');image.src=reader.result;};reader.readAsDataURL(file);event.target.value='';});
$$('[data-mode]').forEach(button=>button.addEventListener('click',()=>switchMode(button.dataset.mode)));
$$('[data-guide-step]').forEach(button=>button.addEventListener('click',()=>setGuideStep(Number(button.dataset.guideStep))));
$('#startGuidanceBtn').addEventListener('click',()=>{if(!state.guideId){toast('先选择一款线稿');return;}setGuideStep(1);setTool('brush');toast('第 1 步：沿着淡金线稿描出外轮廓');});
$('#autoCompleteGuideBtn').addEventListener('click',completeRemainingGuide);

function setRay(event){const rect=productCanvas.getBoundingClientRect();pointerNdc.x=((event.clientX-rect.left)/rect.width)*2-1;pointerNdc.y=-((event.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointerNdc,camera);}
productCanvas.addEventListener('click',event=>{setRay(event);const hit=raycaster.intersectObjects(productRoot.children,true).find(x=>x.object.userData.shapeId);if(hit)setSelection(state.shapes.find(s=>s.id===hit.object.userData.shapeId));});
function resizeRenderer(){const rect=productCanvas.getBoundingClientRect();if(!rect.width||!rect.height)return;renderer.setSize(rect.width,rect.height,false);const aspect=rect.width/rect.height;camera.left=-.075*aspect;camera.right=.075*aspect;camera.top=.075;camera.bottom=-.075;camera.updateProjectionMatrix();}
new ResizeObserver(resizeRenderer).observe(stage);
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera);}animate();

$('#undoBtn').addEventListener('click',undo);$('#redoBtn').addEventListener('click',redo);$('#saveBtn').addEventListener('click',()=>{persist(true);downloadJson();});
window.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?redo():undo();}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'){event.preventDefault();duplicateSelected();}if(event.key==='Escape')$('#textModal').classList.add('hidden');});
$('#projectName').addEventListener('input',()=>persist());
$('#projectName').addEventListener('change',syncProjectPicker);
$('#newProjectBtn').addEventListener('click',()=>createProject(`新项目 ${projectRecords.length+1}`));
$('#projectPicker').addEventListener('change',event=>openProject(event.target.value));
function download(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function filename(){return ($('#projectName').value.trim()||'三星堆浮雕冰箱贴').replace(/[\\/:*?"<>|]/g,'_');}
function downloadJson(){download(`${filename()}-design.json`,new Blob([JSON.stringify({name:$('#projectName').value,...JSON.parse(snapshot())},null,2)],{type:'application/json'}));}
$('#exportBtn').addEventListener('click',()=>{rebuild3d();const savedScale=productRoot.scale.clone();productRoot.scale.setScalar(1000);productRoot.updateMatrixWorld(true);const result=new STLExporter().parse(productRoot,{binary:true});productRoot.scale.copy(savedScale);productRoot.updateMatrixWorld(true);download(`${filename()}-3d-print.stl`,new Blob([result],{type:'model/stl'}));toast('STL 已按毫米单位导出（单色网格）；设计 JSON 可继续编辑');});
$('#pngBtn').addEventListener('click',()=>canvas.toBlob(blob=>{if(blob)download(`${filename()}-front.png`,blob);},'image/png'));

$$('.inspector-tab').forEach(button=>button.addEventListener('click',()=>{$$('.inspector-tab').forEach(b=>b.classList.toggle('active',b===button));$$('.panel-view').forEach(p=>p.classList.toggle('active',p.id===(button.dataset.panel==='layers'?'layersPanel':'propertiesPanel')));}));
const aiWorkflow={results:[],selected:new Map(),candidate:null,jobId:null,timer:null,searchAbort:null};
const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function selectedRefs(){return [...aiWorkflow.selected.values()];}
function finalDesignPrompt(){const fidelity={inspired:'仅取文化灵感，不照搬单件文物形态',borrowed:'明显借鉴所选文物的轮廓或纹样特征，但形成原创组合',close:'较高程度贴近所选文物可见形态，仅作适度设计转化'}[$('#fidelity').value],complexity={simple:'简洁，减少细碎纹样并留出较大的填色区域',medium:'适中复杂度，细节与可填色面积平衡',ornate:'繁复装饰，增加有组织的纹样层次但保持线区分离'}[$('#complexity').value];return `用户创意：${$('#ideaInput').value.trim()||'根据用户选定的文物参考，创作三星堆主题冰箱贴线稿'}。${fidelity}。${complexity}。左右对称程度 ${$('#symmetry').value}%，装饰密度 ${$('#ornamentDensity').value}%，主体占画面 ${$('#subjectScale').value}%。正面视角、单体居中、纯白背景，适合作为实体冰箱贴正面线稿。仅使用干净黑色均匀线条，闭合外轮廓，内部纹样边界清楚并尽量形成可填色闭合区域。线条平滑连续，不粘连、不重复、不随机断裂。不要灰阶、阴影、透视、材质渲染、包装、手、展示架、文字、签名、水印和多余边框。参考图仅用于创意启发，不声称考古复原。模型输出是位图草稿，不能视为已通过尺寸、线宽、闭合度或生产检查。`;}
function updatePrompt(){if(!$('#finalPrompt').dataset.edited)$('#finalPrompt').value=finalDesignPrompt();$('#ideaCount').textContent=`${$('#ideaInput').value.length} / 500`;$('#symmetryValue').textContent=`${$('#symmetry').value}%`;$('#ornamentValue').textContent=`${$('#ornamentDensity').value}%`;$('#subjectValue').textContent=`${$('#subjectScale').value}%`;}
function updateGenerateEnabled(){const configured=$('#aiServiceStatus').dataset.generate==='true';$('#generateBtn').disabled=!configured||!selectedRefs().length||!$('#ideaInput').value.trim()||!!aiWorkflow.jobId;}
function renderSelectedRefs(){const refs=selectedRefs();$('#selectedRefCount').textContent=String(refs.length);$('#kbSelected').innerHTML=refs.length?refs.map(r=>`<button class="selected-ref" data-remove-ref="${escapeText(r.id)}"><img src="${escapeText(r.imageUrl)}" alt=""><span>${escapeText(r.name)}</span><b>×</b></button>`).join(''):'<span class="empty-inline">选择一张或多张文物图录作为灵感参考。</span>';$('#kbSelected').querySelectorAll('[data-remove-ref]').forEach(b=>b.addEventListener('click',()=>{aiWorkflow.selected.delete(b.dataset.removeRef);renderSelectedRefs();renderSearchResults();updateGenerateEnabled();}));}
function renderSearchResults(){const root=$('#kbResults');root.replaceChildren();for(const item of aiWorkflow.results){const selected=aiWorkflow.selected.has(item.id),card=document.createElement('article');card.className='kb-card';const image=document.createElement('img');image.src=item.imageUrl;image.alt=item.name;image.title='点击查看图录裁图';image.addEventListener('click',()=>{const w=window.open(item.imageUrl,'_blank','noopener');if(!w)toast('浏览器阻止了新窗口，请允许查看图片');});const body=document.createElement('div');body.className='kb-card-body';body.innerHTML=`<b>${escapeText(item.name)}</b><small>${escapeText(item.category||'类别未载明')} · 出土编号 ${escapeText(item.inventoryNumber||'未载明')}</small><small>${escapeText(item.sourceTitle||'来源未载明')} · ${escapeText(item.page||item.sourceLocator||'页码未载明')}</small><small class="match-note">${escapeText(item.matchExplanation||'目录字段匹配')} · ${item.score!=null?`匹配分 ${Number(item.score).toFixed(2)}`:''}</small><small>图像使用权：${escapeText(item.rightsStatus==='unknown'?'待核实':item.rightsStatus)}</small>`;const btn=document.createElement('button');btn.className='secondary-button';btn.textContent=selected?'移除参考':'加入参考';btn.addEventListener('click',()=>{if(selected)aiWorkflow.selected.delete(item.id);else if(aiWorkflow.selected.size<3)aiWorkflow.selected.set(item.id,item);else{toast('最多选择 3 张参考图');return;}renderSearchResults();renderSelectedRefs();updateGenerateEnabled();});card.append(image,body,btn);root.append(card);}}
async function loadKbStatus(){try{const r=await fetch('/experience/diy/api/kb/status');const s=await r.json(),indexed=Number(s.vectorIndex?.indexed)||0,vectorReady=!!s.vectorConfigured&&indexed>0,provider=s.imageProvider==='volcengine'?'火山方舟 Seedream':'百炼万相';$('#aiServiceStatus').textContent=`本地知识库 ${s.records} 条 · ${indexed?'向量 '+indexed+' 条':'向量未索引'} · ${s.generationConfigured?provider+' 已配置':provider+' 未配置'}`;$('#aiServiceStatus').title=indexed?`向量索引更新于 ${s.vectorIndex.updatedAt||'未知'}；${s.vectorConfigured?'查询服务已配置':'缺少向量查询 API Key'}`:'语义检索索引未建立';$('#aiServiceStatus').dataset.generate=String(!!s.generationConfigured);$('#kbSearchStatus').textContent=vectorReady?'语义向量 + 目录字段混合检索已启用。':indexed?'已存在图像向量，但缺少查询 API Key；当前使用本地目录关键词检索。':'向量索引未建立；当前可用本地目录字段关键词检索。';if(!s.generationConfigured)$('#aiStatus').textContent=`${provider}生图未配置。检索仍可用；请设置服务端 ${s.imageProvider==='volcengine'?'ARK_API_KEY':'DASHSCOPE_API_KEY'} 并重启本地服务。`;else $('#aiStatus').textContent=`${provider}已连接配置。请选择文物参考后提交真实生成任务；模型结果以实际响应为准。`;}catch{$('#aiServiceStatus').textContent='本地服务不可用';$('#kbSearchStatus').textContent='无法连接本地知识库服务。请使用 npm run serve 启动。';}updateGenerateEnabled();}
async function searchArtifacts(){const q=$('#ideaInput').value.trim();if(!q){$('#ideaInput').focus();$('#kbSearchStatus').textContent='先写下你的创意，再检索相关文物资料。';return;}aiWorkflow.searchAbort?.abort();const controller=new AbortController();aiWorkflow.searchAbort=controller;$('#kbSearchBtn').disabled=true;$('#kbSearchStatus').textContent='正在检索本地文物知识库…';try{const r=await fetch('/experience/diy/api/kb/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q,category:$('#kbCategory').value||null}),signal:controller.signal});const data=await r.json();if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);aiWorkflow.results=data.results||[];renderSearchResults();const method=data.mode==='semantic'?'向量 + 目录混合排序':data.fallbackReason||data.index?.indexed?'目录字段关键词匹配（语义查询暂不可用）':'目录关键词匹配（语义索引未建立）';$('#kbSearchStatus').textContent=aiWorkflow.results.length?`找到 ${aiWorkflow.results.length} 条本地记录 · ${method}`:'本地知识库没有匹配记录。请缩短描述、换用文物名称或调整类别筛选。';}catch(e){if(e.name!=='AbortError')$('#kbSearchStatus').textContent=`检索失败：${e.message}`;}finally{$('#kbSearchBtn').disabled=false;}}
$('#ideaInput').addEventListener('input',()=>{delete $('#finalPrompt').dataset.edited;updatePrompt();updateGenerateEnabled();});$('#clearIdeaBtn').addEventListener('click',()=>{$('#ideaInput').value='';delete $('#finalPrompt').dataset.edited;updatePrompt();updateGenerateEnabled();});
$$('[data-idea]').forEach(button=>button.addEventListener('click',()=>{const value=button.dataset.idea,parts=$('#ideaInput').value.split(/[，,、；;\s]+/).filter(Boolean);if(parts.includes(value)){button.classList.remove('active');$('#ideaInput').value=parts.filter(x=>x!==value).join('，');}else{button.classList.add('active');$('#ideaInput').value=[...parts,value].join('，');}delete $('#finalPrompt').dataset.edited;updatePrompt();updateGenerateEnabled();}));
$('#kbSearchBtn').addEventListener('click',searchArtifacts);$('#kbCategory').addEventListener('change',()=>{if(aiWorkflow.results.length)searchArtifacts();});$('#clearRefsBtn').addEventListener('click',()=>{aiWorkflow.selected.clear();renderSelectedRefs();renderSearchResults();updateGenerateEnabled();});
['fidelity','complexity','symmetry','ornamentDensity','subjectScale'].forEach(id=>{const el=$(`#${id}`);el.addEventListener('input',()=>{delete $('#finalPrompt').dataset.edited;updatePrompt();});el.addEventListener('change',()=>{delete $('#finalPrompt').dataset.edited;updatePrompt();});});$('#finalPrompt').addEventListener('input',()=>{$('#finalPrompt').dataset.edited='true';});updatePrompt();loadKbStatus();
function renderCandidates(candidates){const root=$('#aiCandidates');root.replaceChildren();aiWorkflow.candidate=null;$('#importAiBtn').disabled=true;for(const item of candidates||[]){const card=document.createElement('article');card.className='ai-candidate';card.dataset.candidateId=item.id;const img=document.createElement('img');img.src=item.imageUrl;img.alt='AI生成的线稿';img.addEventListener('click',()=>{const w=window.open(item.imageUrl,'_blank','noopener');if(!w)toast('浏览器阻止了新窗口，请允许查看图片');});const tag=document.createElement('small');tag.textContent='AI 线稿 · 位图引导底稿';const pick=document.createElement('button');pick.className='secondary-button';pick.textContent='使用这张线稿';pick.addEventListener('click',()=>{aiWorkflow.candidate=item;root.querySelectorAll('.ai-candidate').forEach(x=>x.classList.toggle('selected',x===card));$('#importAiBtn').disabled=false;});card.append(img,tag,pick);root.append(card);}}
async function normalizeAiLineart(source){const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('无法读取生成的线稿'));img.src=source;});const max=1600,scale=Math.min(1,max/Math.max(image.width,image.height)),w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale)),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);const frame=ctx.getImageData(0,0,w,h),hist=new Uint32Array(256),gray=new Uint8Array(w*h);for(let i=0;i<gray.length;i++){const p=i*4,l=Math.round(.2126*frame.data[p]+.7152*frame.data[p+1]+.0722*frame.data[p+2]);gray[i]=l;hist[l]++;}let total=gray.length,sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];let sumB=0,wB=0,maxVariance=-1,threshold=200;for(let i=0;i<256;i++){wB+=hist[i];if(!wB)continue;const wF=total-wB;if(!wF)break;sumB+=i*hist[i];const mB=sumB/wB,mF=(sum-sumB)/wF,variance=wB*wF*(mB-mF)*(mB-mF);if(variance>maxVariance){maxVariance=variance;threshold=i;}}threshold=Math.min(238,Math.max(90,threshold));const ink=new Uint8Array(gray.length);for(let i=0;i<gray.length;i++)ink[i]=gray[i]<=threshold?1:0;const seen=new Uint8Array(ink.length),queue=new Int32Array(ink.length);let removed=0;for(let i=0;i<ink.length;i++){if(!ink[i]||seen[i])continue;let head=0,tail=0;queue[tail++]=i;seen[i]=1;while(head<tail){const at=queue[head++],x=at%w,y=(at/w)|0;for(const next of [x>0?at-1:-1,x+1<w?at+1:-1,y>0?at-w:-1,y+1<h?at+w:-1])if(next>=0&&ink[next]&&!seen[next]){seen[next]=1;queue[tail++]=next;}}if(tail<=2){for(let n=0;n<tail;n++)ink[queue[n]]=0;removed++;}}const out=ctx.createImageData(w,h);for(let i=0;i<ink.length;i++){const p=i*4,v=ink[i]?0:255;out.data[p]=v;out.data[p+1]=v;out.data[p+2]=v;out.data[p+3]=255;}ctx.putImageData(out,0,0);return{dataUrl:canvas.toDataURL('image/png'),width:w,height:h,threshold,removedNoiseComponents:removed,processing:'白底合成、灰度阈值二值化、移除不超过2像素的孤立噪点；未做矢量化和生产合格检查'};}
async function pollJob(){if(!aiWorkflow.jobId)return;try{const r=await fetch(`/experience/diy/api/ai/lineart-jobs/${encodeURIComponent(aiWorkflow.jobId)}`);const job=await r.json();if(!r.ok)throw new Error(job.error||`HTTP ${r.status}`);$('#aiStatus').textContent=job.message||`生成状态：${job.status}`;if(job.status==='succeeded'){aiWorkflow.jobId=null;$('#cancelJobBtn').classList.add('hidden');renderCandidates(job.candidates||[]);updateGenerateEnabled();if(!job.candidates?.length)$('#aiStatus').textContent='任务完成，但服务没有返回可用图片。请重新生成。';return;}if(['failed','cancelled'].includes(job.status)){aiWorkflow.jobId=null;$('#cancelJobBtn').classList.add('hidden');updateGenerateEnabled();return;}aiWorkflow.timer=setTimeout(pollJob,2500);}catch(e){$('#aiStatus').textContent=`读取生成状态失败：${e.message}。保留了参考图和设计设置，可重新尝试。`;aiWorkflow.jobId=null;$('#cancelJobBtn').classList.add('hidden');updateGenerateEnabled();}}
$('#generateBtn').addEventListener('click',async()=>{const refs=selectedRefs();if(!refs.length){toast('先检索并挑选文物参考图');return;}if(!$('#ideaInput').value.trim()){toast('先描述你想创作的冰箱贴');return;}$('#finalPrompt').value=$('#finalPrompt').value||finalDesignPrompt();$('#generateBtn').disabled=true;$('#aiStatus').textContent='正在创建单张线稿生成任务…';$('#aiCandidates').replaceChildren();try{const r=await fetch('/experience/diy/api/ai/lineart-jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({description:$('#ideaInput').value.trim(),prompt:$('#finalPrompt').value,referenceIds:refs.map(x=>x.id),references:refs.map(x=>({id:x.id,name:x.name,category:x.category,inventoryNumber:x.inventoryNumber,citation:x.citation})),controls:{fidelity:$('#fidelity').value,complexity:$('#complexity').value,symmetry:Number($('#symmetry').value),ornamentDensity:Number($('#ornamentDensity').value),subjectScale:Number($('#subjectScale').value)},count:1})});const data=await r.json();if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);aiWorkflow.jobId=data.id;$('#cancelJobBtn').classList.remove('hidden');$('#aiStatus').textContent='任务已提交，正在生成一张线稿。';pollJob();}catch(e){$('#aiStatus').textContent=`无法生成：${e.message}。你的描述、参考图和设计参数已保留，可以配置服务后重试。`;updateGenerateEnabled();}});
$('#cancelJobBtn').addEventListener('click',async()=>{if(!aiWorkflow.jobId)return;const id=aiWorkflow.jobId;clearTimeout(aiWorkflow.timer);$('#cancelJobBtn').disabled=true;try{await fetch(`/experience/diy/api/ai/lineart-jobs/${encodeURIComponent(id)}/cancel`,{method:'POST'});$('#aiStatus').textContent='已请求取消生成。';}catch{}finally{aiWorkflow.jobId=null;$('#cancelJobBtn').disabled=false;$('#cancelJobBtn').classList.add('hidden');updateGenerateEnabled();}});
$('#importAiBtn').addEventListener('click',async()=>{const chosen=aiWorkflow.candidate;if(!chosen)return;$('#importAiBtn').disabled=true;try{const r=await fetch('/experience/diy/api/projects/import-ai-lineart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({candidateId:chosen.id,projectName:'AI 共创线稿'})});const data=await r.json();if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);$('#aiStatus').textContent='正在整理白底黑线并清理微小孤立噪点…';const normalized=await normalizeAiLineart(data.project.guideSource);const refs=selectedRefs(),metadata={...data.project.guideMetadata,description:$('#ideaInput').value.trim(),prompt:$('#finalPrompt').value,controls:{fidelity:$('#fidelity').value,complexity:$('#complexity').value,symmetry:Number($('#symmetry').value),ornamentDensity:Number($('#ornamentDensity').value),subjectScale:Number($('#subjectScale').value)},references:refs.map(x=>({id:x.id,name:x.name,category:x.category,inventoryNumber:x.inventoryNumber,citation:x.citation,imageUrl:x.imageUrl})),originalImageUrl:data.project.guideSource,normalization:normalized,dataUrlBytes:normalized.dataUrl.length};activateCustomGuide(normalized.dataUrl,'AI 共创线稿',data.project.guideId,metadata);$('#aiStatus').textContent=`线稿已整理为 ${normalized.width}×${normalized.height} 黑白引导底稿，清除 ${normalized.removedNoiseComponents} 个微小孤立噪点。未自动矢量化或判定生产合格；现在可继续描线、填色和 3D 编辑。`;}catch(e){$('#aiStatus').textContent=`导入失败：${e.message}。候选方案仍保留，可重试。`;$('#importAiBtn').disabled=false;}});
$('#checkBtn').addEventListener('click',()=>{
  const errors=[];if(!state.shapes.length)errors.push('还没有绘制纹样');const thin=state.shapes.some(s=>s.type==='stroke'&&s.width<1);if(thin)errors.push('有金属线低于 1 mm，建议加粗');const tiny=state.shapes.some(s=>s.type==='area'&&s.points.length<5);if(tiny)errors.push('有色块面积过小');
  if(errors.length){$('#qualityMessage').textContent=errors.join('；');toast(errors[0]);}else{$('#qualityMessage').textContent='轮廓、线宽与尺寸初检通过，可导出 STL 打样';toast('初步结构检查通过');}
});

function lighten(hex,amount){return mixColor(hex,'#ffffff',amount/100);}function darken(hex,amount){return mixColor(hex,'#000000',amount/100);}function mixColor(a,b,t){const toRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const x=toRgb(a),y=toRgb(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');}
function loadProject(){
  buildSketchCards();
  let active=null;
  try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(saved&&Array.isArray(saved.projects)){projectRecords=saved.projects;activeProjectId=saved.activeId;active=projectRecords.find(p=>p.id===activeProjectId)||null;}else{const legacy=JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY)||'null');if(legacy){const project={...legacy,id:`history-${Date.now()}`,name:`历史项目 · ${legacy.name||'未命名'}`,updatedAt:Date.now()};projectRecords.push(project);}}}
  catch{projectRecords=[];activeProjectId=null;}
  if(active)applyProject(active);else{activeProjectId=null;createProject('新建项目');}resizeRenderer();
}
loadProject();
