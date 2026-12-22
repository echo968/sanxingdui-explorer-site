// Shared generation gates. Provider adapters live in live.mjs.
export function validateVideoRequest(body){const a=body?.approval;const fail=message=>{throw Object.assign(Error(message),{status:409,publicMessage:message});};
 if(!body?.idempotencyKey||!body?.shot?.id)fail('缺少镜头或幂等键');
 if(!a?.scriptConfirmed||!a?.boardConfirmed||!a.shots?.length||!a.shots.every(s=>s.locked)||!a.shots.some(s=>s.id===body.shot.id))fail('请先确认脚本并锁定全部分镜');
 if(!a.scripts?.length||!a.scripts.every(s=>s.text?.trim()&&(s.kind==='艺术演绎'||s.reviewed)))fail('史实段落尚未核实');
}
