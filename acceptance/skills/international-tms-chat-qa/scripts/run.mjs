import {review} from './review.mjs';
import {validate} from './definitions.mjs';
import assert from 'node:assert/strict';
function sample(sea){
 const p=sea?{mode:'SEA',shipmentNo:'SHP0000000001',numberType:'MASTER_BILL',number:'TEST00000001',pol:'CNSHA',pod:'USLAX'}:{mode:'AIR',shipmentNo:'SHP0000000003',number:'000-00000000'};
 const id=sea?'101':'102',tenantId='DEMO';
 return {scope:true,p,data:{
 itms_fourpl:{tenantId,shipmentNo:p.shipmentNo,...(sea?{planETA:'2027-01-02T08:00:00-08:00',delivery:'2027-01-04T16:00:00-08:00'}:{plannedPieces:100})},
 itms_sky:{tenantId,content:[{id,masterBillNo:p.number}]},
 itms_sky_tracking:{tenantId,subscriptionId:id,detail:sea?{eta:'2027-01-04T08:00:00-08:00'}:{arrivedPieces:80},track_detail:[sea?'上海已离港':'洛杉矶首批到达']},
 ...(sea?{itms_schedule:{tenantId,solutions:[{referenceETA:'2027-01-03T06:00:00-08:00'}]}}:{})}}
}
const diff=(a,b)=>typeof a==='string'&&typeof b==='string'&&[a,b].every(x=>/(Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x)))?(Date.parse(a)-Date.parse(b))/3600000:null;
async function run({scope,p,data}){
 if(scope!==true)return {state:'scope_required'};
 const error=validate('itms_review',p);if(error)return {state:'invalid',error};
 const r=await review(p,async (name,q)=>{
 const d=data?.[name];
 if(!d||typeof d!=='object'||!Object.keys(d).length)return {state:'error',errorKind:'missing'};
 return {state:'ready',data:d}
 });
 if(!r.sources)return r;
 const f=r.sources.itms_fourpl,t=r.sources.itms_sky_tracking?.detail;
 const metric=p.mode==='SEA'?{etaChangeHours:diff(t?.eta,f?.planETA),hoursToDelivery:diff(f?.delivery,t?.eta)}:{unconfirmedPieces:[f?.plannedPieces,t?.arrivedPieces].every(n=>Number.isSafeInteger(n)&&n>=0)&&f.plannedPieces>=t.arrivedPieces?f.plannedPieces-t.arrivedPieces:null};
 return {...r,metric}
}
const arg=process.argv[2];
if(arg==='demo'){
 console.log(JSON.stringify({simulation:'2026-12-24 16:00 北京时间',sea:await run(sample(true)),air:await run(sample(false)),tasks:['16:30 北京时间 目的站核实余货航班','17:00 北京时间 出口操作核实靠泊、放行与提派窗口']}));
}else if(arg==='replay'){
 let raw='';for await(const chunk of process.stdin)raw+=chunk;
 try{console.log(JSON.stringify(await run(JSON.parse(raw))))}catch{console.error('输入格式有误');process.exitCode=1}
}else if(arg==='test'){
 const s=sample(true),a=sample(false);
 assert.equal((await run(s)).metric.etaChangeHours,48);
 assert.equal((await run(s)).metric.hoursToDelivery,8);
 assert.equal((await run(a)).metric.unconfirmedPieces,20);
 assert(!(await run(a)).trace.some(x=>x.name==='itms_schedule'));
 assert.equal((await run({...s,scope:false})).state,'scope_required');
 s.data.itms_sky.tenantId='OTHER';assert.equal((await run(s)).state,'tenant_conflict');
 const d=sample(true);d.data.itms_sky.content.push({id:'103'});assert((await run(d)).gaps.includes('choose_subscription'));
 delete a.data.itms_sky_tracking;assert.equal((await run(a)).metric.unconfirmedPieces,null);
 assert.equal((await run(a)).state,'partial');
 const x=sample(false);x.data.itms_fourpl.shipmentNo='bad';assert.equal((await run(x)).state,'shipment_conflict');
 console.log('10 checks passed')
}else throw Error('demo | replay | test');
