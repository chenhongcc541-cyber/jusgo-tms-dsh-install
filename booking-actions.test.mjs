import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bookingActions,draftBody} from './booking-actions.mjs'
import {booking} from './booking.mjs'
const key='987654321012345678',agent='123456789012345678'
const request={company:'QA',pol:'CNSHA',pod:'AUMEL',date:'2027-01-02',cargo:'QA cargo',boxes:'2×40HQ,20GP×1'}
const create={action:'create',request,forwarderId:agent}
const submit={action:'submit',id:key,number:'BK-QA'}
function rig(t,ledger){
 const s={enabled:true,account:'qa-fixture-only',time:1,writes:[],row:{id:key,status:'DRAFT',orderNumber:'BK-QA',forwarderId:agent,forwarderName:'Partner',emailToForwarder:'qa@example.invalid',shipperName:'QA',portOfLoading:'CNSHA',portOfDischarge:'AUMEL'}}
 const api=bookingActions({ledger,getConfig:()=>({JUSGO_KEY:s.account}),allowed:()=>s.enabled,now:()=>s.time})
 const ok=data=>Response.json({success:true,data})
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  assert.equal(o.headers.Authorization,'Bearer '+s.account)
  assert.equal(o.redirect,'error')
  const path=new URL(url).pathname
  if(path.endsWith('/forwarder-companies/detail/'+agent))return ok({id:agent,companyName:'Partner',email:s.email||'qa@example.invalid',collaborationMode:'EMAIL_COLLABORATION'})
  if(path.endsWith('/booking-orders/search'))return ok({totalElements:0,content:[]})
  if(path.endsWith('/booking-orders/'+key))return ok(s.row)
  s.writes.push([path,o])
  if(s.timeout)throw Error('lost')
  if(path.endsWith('/create'))return new Response('{"success":true,"data":'+key+'}')
  if(path.endsWith('/'+key+'/submit')){
   if(!s.stale)s.row.status='BOOKING'
   return ok(null)
  }
  throw Error('unknown route')
 })
 return Object.assign(s,{review:a=>api.run('host_booking_review',a),commit:({ticket,action},confirm=true)=>api.run('host_booking_commit',{ticket,action,confirm}),reset:api.reset})
}
test('two distinct confirmations and readbacks, preserving both 64-bit IDs',async t=>{
 const s=rig(t),p=await s.review(create)
 assert.equal(s.writes.length,0);assert.equal(p.review.emailToForwarder,'qa@example.invalid')
 const result=await s.commit(p)
 assert.equal(result.verified,true);assert.equal(result.id,key);assert.equal(result.status,'DRAFT')
 assert.equal(s.writes.length,1);assert.match(s.writes[0][1].body,/"forwarderId":123456789012345678,/)
 const body=JSON.parse(s.writes[0][1].body)
 assert.equal(body.submit,false);assert.equal(body.quantity,3)
 await assert.rejects(s.commit(p),/使用过/)
 const second=await s.review(submit)
 assert.equal(s.writes.length,1)
 const final=await s.commit(second)
 assert.equal(final.verified,true);assert.equal(final.status,'BOOKING');assert.match(final.message,/待核实/)
 assert.equal(s.writes[1][0],'/api/ai-booking-collaboration/booking-orders/'+key+'/submit')
 assert.equal(s.writes[1][1].body,undefined)
})
test('disabled host, no explicit confirmation, expired, revoked or changed credentials never write',async t=>{
 const s=rig(t)
 s.enabled=false
 const preview=await s.review(create)
 assert.equal(preview.ticket,undefined);await assert.rejects(s.commit(preview))
 s.enabled=true
 const v=await s.review(create)
 await assert.rejects(s.commit(v,false));s.time+=310000;await assert.rejects(s.commit(v))
 const changed=await s.review(create);s.account='another-fixture';await assert.rejects(s.commit(changed))
 const gone=await s.review(create);s.reset();await assert.rejects(s.commit(gone))
 assert.equal(s.writes.length,0)
})
test('changed recipients, changed draft or attachments stop submission',async t=>{
 const s=rig(t)
 const r=await s.review(submit)
 s.row.quantity=42;await assert.rejects(s.commit(r))
 const p=await s.review(submit);s.email='changed@example.invalid';await assert.rejects(s.commit(p))
 s.row.attachments=[{}];await assert.rejects(s.review(submit))
 assert.equal(s.writes.length,0)
})
test('uncertain create locks a duplicate, unchanged submit is not confirmed, no automatic retry',async t=>{
 const s=rig(t);s.timeout=true
 const p=await s.review(create),p2=await s.review(create)
 const [a,b]=await Promise.allSettled([s.commit(p),s.commit(p2)])
 assert.equal(a.value.verified,false);assert.equal(b.status,'rejected')
 assert.equal(s.writes.length,1)
 s.timeout=false;s.stale=true;assert.equal((await s.commit(await s.review(submit))).verified,false)
 assert.equal(s.writes.length,2)
})
test('draft ignores injected submit and recipients; model interface stays preview-only',async t=>{
 const s=rig(t)
 assert.throws(()=>draftBody({...request,boxes:'0x40HQ'}))
 const o=draftBody({...request,submit:true,emailCc:'test@example.invalid'})
 assert.equal(o.submit,false);assert.equal(o.emailCc,undefined)
 const p=await booking({operation:'createBookingOrder_1',input:JSON.stringify({body:{submit:true}})},{JUSGO_KEY:s.account})
 assert.equal(p.sent,false);assert.equal(s.writes.length,0)
})

test('interactive UAT panel reuses the same JusGO credential without requiring a second opt-in; explicit deny wins',async t=>{
 const {panelPolicy}=await import('./booking-actions.mjs')
 const old=process.env.JUSGO_BOOKING_ALLOW_WRITE
 delete process.env.JUSGO_BOOKING_ALLOW_WRITE
 t.after(()=>{if(old===undefined)delete process.env.JUSGO_BOOKING_ALLOW_WRITE;else process.env.JUSGO_BOOKING_ALLOW_WRITE=old})
 assert.equal(panelPolicy({FOURPL_KEY:'unrelated'}),'connect')
 assert.equal(panelPolicy({JUSLINK_KEY:'fixture'}),'confirm')
 const s=rig(t)
 const api=bookingActions({getConfig:()=>({JUSGO_KEY:s.account,JUSLINK_KEY:'wrong-default'})})
 const check=()=>api.run('host_booking_review',create)
 const commit=r=>api.run('host_booking_commit',{action:'create',ticket:r.ticket,confirm:true})
 const first=await check()
 assert.equal(first.enabled,true);assert.equal(s.writes.length,0)
 process.env.JUSGO_BOOKING_ALLOW_WRITE='0'
 await assert.rejects(commit(first));assert.equal((await check()).enabled,false);assert.equal(s.writes.length,0)
 delete process.env.JUSGO_BOOKING_ALLOW_WRITE
 assert.equal((await commit(await check())).verified,true)
 assert.equal(s.writes.length,1)
})
test('JusGO server denial is distinct from local read-only and cannot return a successful receipt',async t=>{
 const s=rig(t),normal=globalThis.fetch
 t.mock.method(globalThis,'fetch',async(url,o)=>url.endsWith('/create')?new Response(null,{status:403}):normal(url,o))
 await assert.rejects(s.commit(await s.review(create)),/UAT 拒绝当前 JusGO/)
})

test('SQLite blocks identical draft after lost response across host restarts, separately by credential',async t=>{
 const {DatabaseSync}=await import('node:sqlite')
 const db=new DatabaseSync(':memory:')
 const ledger=()=>({prepare(sql){const q=db.prepare(sql);let values=[]
  return {bind(...a){values=a;return this},run(){return {meta:q.run(...values)}}}}})
 const s=rig(t,ledger)
 s.timeout=true
 assert.equal((await s.commit(await s.review(create))).verified,false)
 const retry=async()=>{
  const api=bookingActions({ledger,getConfig:()=>({JUSGO_KEY:s.account})})
  const p=await api.run('host_booking_review',create)
  return api.run('host_booking_commit',{confirm:true,ticket:p.ticket,action:'create'})
 }
 await assert.rejects(retry(),/禁止重复写入/)
 assert.equal(s.writes.length,1)
 s.account='second-fixture';s.timeout=false
 assert.equal((await retry()).verified,true)
 await assert.rejects(retry(),/禁止重复写入/)
 assert.equal(s.writes.length,2)
 db.close()
})

function decisions(t){
 const row={id:'1',orderNumber:'QA-1',forwarderId:'2',status:'BOOKING',portOfLoading:'CNSHA',portOfDischarge:'USLAX'}
 const cost={feeItemName:'Ocean',currency:'USD',billingUnit:'BOX',unitPrice:150,billingQuantity:2}
 const detail={...row,id:'3',bookingOrderId:'1',canBeConfirmed:true,isExpired:false,status:'PENDING',receiptType:'QUOTE',costDetails:[cost]}
 const writes=[]
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(o.method==='GET')return Response.json({success:true,data:url.endsWith('/1/3')?detail:url.endsWith('/4')?{...row,id:'4',orderNumber:'QA-4',status:'DRAFT'}:row})
  writes.push([url.split('booking-orders/')[1],o.body])
  if(url.endsWith('/cancel'))row.status='CANCELLED'
  if(url.endsWith('/confirm/3'))row.confirmedReceiptId='3'
  return Response.json({success:true,data:url.endsWith('/rebook')?4:null})
 })
 const api=bookingActions({getConfig:()=>({JUSGO_KEY:'fixture'}),allowed:()=>true})
 return {row,detail,writes,review:(action,extra={})=>api.run('host_booking_review',{action,number:'QA-1',id:'1',receiptId:'3',...extra}),commit:({ticket,action},confirm=true)=>api.run('host_booking_commit',{ticket,action,confirm})}
}
test('review receipt locks price, identity and validity until confirmation and same-id readback',async t=>{
 const s=decisions(t)
 for(const [k,v] of Object.entries({forwarderId:'4',isExpired:true,bookingOrderId:'5',canBeConfirmed:false,portOfLoading:'OTHER',status:'PROCESSED'})){
  const old=s.detail[k];s.detail[k]=v
  await assert.rejects(s.review('accept'));s.detail[k]=old
 }
 const a=await s.review('accept')
 s.detail.costDetails[0].unitPrice=153
 await assert.rejects(s.commit(a))
 const b=await s.review('accept')
 await assert.rejects(s.commit(b,false))
 assert.equal(s.writes.length,0)
 assert.ok((await s.commit(b)).verified)
 assert.deepEqual(s.writes,[['1/confirm/3',JSON.stringify(s.detail.costDetails)]])
 await assert.rejects(s.commit(b))
})
test('cancel requires typed number and reason, rebook must use terminal source and different draft',async t=>{
 const s=decisions(t)
 await assert.rejects(s.review('rebook'))
 await assert.rejects(s.review('cancel',{typedNumber:'QA-1'}))
 await assert.rejects(s.review('cancel',{typedNumber:'QA-2',reason:'QA'}))
 const c=await s.review('cancel',{typedNumber:'QA-1',reason:'QA'})
 assert.equal(s.writes.length,0)
 assert.ok((await s.commit(c)).verified)
 const next=await s.commit(await s.review('rebook'))
 assert.ok(next.verified&&next.id==='4'&&next.number==='QA-4')
 assert.deepEqual(s.writes,[['1/cancel','{"reason":"QA"}'],['1/rebook',undefined]])
})

test('fill result only for matching shipment, receipt and lane; cross-check both reads and refuse overwrite',async t=>{
 const row={id:'1',orderNumber:'QA1',status:'BOOKING',confirmedReceiptId:'2',portOfLoading:'CNSHA',portOfDischarge:'USLAX'}
 const result={shipmentId:'3',confirmedReceiptId:'2',portOfLoading:'CNSHA',portOfDischarge:'USLAX',vesselName:'Existing'}
 const patches=[]
 let conflict=false
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(o.method==='PUT'){
   assert.ok(url.endsWith('/shipments/3/booking-result'))
   const body=JSON.parse(o.body)
   patches.push(body);Object.assign(result,body)
   return Response.json({success:true,data:null})
  }
  return Response.json({success:true,data:url.endsWith('/booking-orders/1')?row:conflict&&url.endsWith('shipmentId=3')?{...result,confirmedReceiptId:'8'}:result})
 })
 const api=bookingActions({getConfig:()=>({JUSGO_KEY:'fixture'}),allowed:()=>true})
 const review=(values,extra={})=>api.run('host_booking_review',{id:'1',number:'QA1',action:'result',receiptId:'2',shipmentId:'3',values,...extra})
 const commit=p=>api.run('host_booking_commit',{ticket:p.ticket,confirm:true,action:'result'})
 const values={soNumber:'TEST',etd:'2027-03-01T10:00'}
 await assert.rejects(review(values,{shipmentId:'9'}))
 await assert.rejects(review({vesselName:'Replace'}))
 await assert.rejects(review({blNumber:'excluded'}))
 await assert.rejects(review({...values,eta:'2027-02-28T10:00'}))
 const p=await review(values)
 conflict=true
 await assert.rejects(commit(p))
 assert.equal(patches.length,0)
 conflict=false
 const b=await review(values)
 assert.ok((await commit(b)).verified)
 assert.deepEqual(patches,[{soNumber:'TEST',etd:'2027-03-01T10:00+08:00'}])
 await assert.rejects(commit(b))
 await assert.rejects(review(values))
})
test('existing copied addresses and attachments are visible and frozen before submitting',async t=>{
 const s=rig(t)
 s.row.emailCc='copy@example.invalid'
 s.row.attachments=[{id:'90',fileName:'qa.txt',fileSize:5,filePath:'private'}]
 const a=await s.review(submit)
 assert.equal(a.review.emailCc,s.row.emailCc)
 assert.equal(a.review.files[0].name,'qa.txt')
 assert.ok(!JSON.stringify(a).includes('private'))
 s.row.attachments[0].fileSize=8
 await assert.rejects(s.commit(a))
 s.row.emailCc='bad'
 await assert.rejects(s.review(submit))
 assert.equal(s.writes.length,0)
})
test('supplier replacement requires terminal origin and a different mail agent',async t=>{
 const s=rig(t),a={...create,replacing:{id:key,number:'BK-QA'}}
 await assert.rejects(s.review(a))
 s.row.status='CANCELLED'
 await assert.rejects(s.review(a))
 s.row.forwarderId='55'
 const v=await s.review(a)
 assert.equal(v.review.replacing,'BK-QA')
 s.row.status='BOOKING'
 await assert.rejects(s.commit(v))
 assert.equal(s.writes.length,0)
})
