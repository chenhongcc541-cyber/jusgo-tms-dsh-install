import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate,closeIssue,snapshot,createWatches} from './watch.mjs'
import {DatabaseSync} from 'node:sqlite'
const H=3600000,t=Date.parse('2027-02-01T00:00Z'),iso=n=>new Date(t+n*H).toISOString()
const watch=()=>({number:'QA-SHIP',id:'1',issues:{},sent:iso(0),baseline:iso(0),node:'ATD',due:iso(0)})
const base={eta:iso(0),inboxChecked:true,timelineComplete:true,timeline:[{status:'DRAFT',occurredTime:iso(0)}]}
test('separate thresholds, evidence-only closure, high priority approval and same-key recurrence',()=>{
 const w=watch()
 evaluate(w,{...base,eta:iso(47.99)},t+24*H-1)
 assert.deepEqual(w.issues,{})
 evaluate(w,{...base,eta:iso(48)},t+24*H)
 assert.deepEqual(Object.keys(w.issues),['eta','mail24'])
 evaluate(w,base,t+24*H+1)
 assert.equal(w.issues.node.state,'open')
 assert.equal(w.issues.eta.state,'review')
 const id=w.issues.eta.id
 closeIssue(w,id,t+25*H)
 evaluate(w,{...base,eta:iso(49)},t+48*H)
 assert.equal(w.issues.eta.id,id)
 assert.equal(w.issues.eta.events.at(-1).event,'复发重开')
 assert.equal(w.issues.mail48.level,'P2')
 evaluate(w,{},t+49*H)
 assert.equal(w.issues.mail24.state,'open')
 assert.equal(w.issues.node.state,'open')
 evaluate(w,{...base,reply:iso(49),timeline:[{status:'ATD',occurredTime:iso(49)}]},t+50*H)
 assert.equal(w.issues.mail24.state,'closed')
 assert.equal(w.issues.mail48.state,'review')
 assert.equal(w.issues.node.state,'review')
})
test('failure and resolution are distinct, repeat observations are idempotent',()=>{
 const w=watch()
 for(let i=0;i<3;i++)evaluate(w,{failure:true},t+i*H)
 assert.equal(w.issues.failure.events.length,1)
 assert.throws(()=>closeIssue(w,w.issues.failure.id,t+3*H))
 evaluate(w,{confirmed:true},t+4*H)
 assert.equal(w.issues.failure.state,'review')
 closeIssue(w,w.issues.failure.id,t+4*H)
 assert.equal(w.issues.failure.state,'closed')
})
test('other order, other sender and unrelated result cannot resolve a watch',async ctx=>{
 const w=watch()
 ctx.mock.method(globalThis,'fetch',async url=>Response.json({success:true,data:
  url.includes('mail-analysis')?{businessId:1,senderEmail:'unrelated@example.invalid',mailThread:[{received:true,messageId:'wrong',mailTime:iso(5)}]}:
  url.includes('booking-result')?{confirmedReceiptId:99,soNumber:'wrong'}:
  url.includes('receipt/')?[{bookingOrderId:3,forwarderId:22,responseTime:iso(4)}]:
  {id:1,orderNumber:w.number,forwarderId:22,emailToForwarder:'qa@example.invalid',confirmedReceiptId:23,mailAnalysisRecordId:2}}))
 const s=await snapshot(w,{JUSGO_KEY:'qa-fixture'})
 assert.equal(s.confirmed,false);assert.equal(s.conflict,true)
 assert.equal(s.reply,undefined);assert.equal(s.inboxChecked,false)
})
test('SQLite watch survives restart, isolates identities, catches up after four hours and retries read failure',async()=>{
 const db=new DatabaseSync(':memory:')
 const store={prepare(sql){const q=db.prepare(sql);let args=[]
  return {bind(...a){args=a;return this},run:()=>q.run(...args),all:()=>({results:q.all(...args)})}}}
 let current=t,owner='one',calls=0,fail=false
 const start=()=>createWatches(store,()=>({JUSGO_KEY:owner}),async()=>{calls++;if(fail)throw Error();return base},()=>current)
 const run=start()
 await run({action:'start',...watch()})
 await assert.rejects(run({action:'start',...watch()}))
 current+=4*H-1
 await run({action:'tick'});assert.equal(calls,1)
 owner='two';assert.equal((await run({action:'list'})).rows.length,0)
 owner='one';current++;fail=true
 const resumed=start()
 assert.ok((await resumed({action:'tick'})).rows[0].error)
 current+=15*60000;fail=false
 const r=(await resumed({action:'tick'})).rows[0]
 assert.equal(calls,3);assert.equal(r.error,'')
 await resumed({action:'start',id:'2',number:'QA2'})
 const a={action:'sent',id:'2',sent:iso(0),confirm:true}
 await assert.rejects(resumed({...a,confirm:false}))
 await assert.rejects(resumed({...a,sent:iso(10)}))
 assert.equal((await resumed(a)).rows.find(w=>w.id==='2').sent,a.sent)
 await assert.rejects(resumed(a))
 db.close()
})
test('only a processed, unambiguous refusal is a rejection',async ctx=>{
 const w=watch(),receipt={bookingOrderId:1,forwarderId:22,responseTime:"2021-01-01T00:00:00Z",receiptType:'REJECT',status:'PROCESSED'},receipts=[receipt]
 ctx.mock.method(globalThis,'fetch',async url=>Response.json({success:true,data:
  url.includes('receipt/')?receipts:url.includes('booking-result')?{}:{id:1,orderNumber:w.number,forwarderId:22}}))
 const read=()=>snapshot(w,{JUSGO_KEY:'fixture'})
 assert.equal((await read()).failure,true)
 receipts.push({...receipt,receiptType:'ACCEPT'})
 const conflict=await read()
 assert.ok(conflict.conflict&&!conflict.failure&&!conflict.reply)
 receipts.shift()
 assert.match((await read()).outcome,/接受/)
})

test('grouped receipts, authenticated correspondence, duplicate suppression and missing cargo information',async ctx=>{
 const w={id:'1',number:'QA'},sent='2021-01-01T00:00:00Z',reply='2021-01-02T01:00:00Z'
 const email='qa@example.invalid'
 const order={id:1,orderNumber:'QA',forwarderId:2,forwarders:[{forwarderId:2,email,lastSendTime:sent}],emailToForwarder:email,mailAnalysisRecordId:5}
 const inbound={messageId:'B',mailTime:reply,received:true}
 const mail={id:5,businessId:1,senderEmail:email,mailThread:[inbound,{messageId:'A',mailTime:sent,received:false},inbound],aiSummary:'请补充毛重',attachmentInfo:[{fileName:'QA.txt',filePath:'private'}],extractedData:[{fieldName:'箱型',confidenceLevel:'LOW'}]}
 const receipt={id:6,bookingOrderId:1,forwarderId:2,status:'PROCESSED',receiptType:'CONFIRM',responseTime:reply}
 const group={forwarderId:2,receipts:[receipt,receipt]}
 const result={}
 ctx.mock.method(globalThis,'fetch',async url=>Response.json({success:true,data:url.includes('receipt/')?[group]:url.includes('booking-result')?result:url.includes('mail-analysis')?mail:order}))
 const read=()=>snapshot(w,{JUSGO_KEY:'fixture'})
 const a=await read()
 assert.equal(a.receiptCount,1);assert.equal(a.sent,sent);assert.equal(a.reply,reply)
 assert.deepEqual(a.mail.missing,['箱型','毛重']);assert.deepEqual(a.mail.files,['QA.txt'])
 assert.equal(a.mail.messages.length,2);assert.ok(a.pending&&!a.confirmed)
 evaluate(w,a,t);assert.equal(w.sent,sent);assert.equal(w.issues.mail48,undefined)
 order.confirmedReceiptId=result.confirmedReceiptId=6;result.soNumber='QA-SO'
 assert.equal((await read()).confirmed,true)
 mail.mailThread.push({...inbound,received:false})
 const conflict=await read()
 assert.ok(conflict.conflict&&!conflict.confirmed&&!conflict.reply)
 group.forwarderId=3
 assert.ok(!(await read()).inboxChecked)
})

test('desktop notification is opt-in, contains no order input, and de-duplicates through restart and recovery',async()=>{
 const db=new DatabaseSync(':memory:')
 const store={prepare(sql){const q=db.prepare(sql);let args=[]
  return {bind(...a){args=a;return this},run:()=>q.run(...args),all:()=>({results:q.all(...args)})}}}
 let calls=0,recovered=false
 const action=a=>createWatches(store,()=>({JUSGO_KEY:'qa-only'}),async()=>recovered?{confirmed:true}:{failure:true},()=>t,async(...args)=>{assert.equal(args.length,0);calls++;return true})(a)
 await action({action:'start',number:'QA',id:'1'})
 assert.equal(calls,0)
 await action({action:'desktop',enabled:true,id:'1'})
 await action({action:'refresh',id:'1'})
 assert.equal(calls,1)
 const w=(await action({action:'ack',id:'1'})).rows[0]
 assert.equal(w.issues.failure.events.at(-1).event,'工作台已读')
 recovered=true
 await action({action:'refresh',id:'1'})
 recovered=false
 await action({action:'refresh',id:'1'})
 assert.equal(calls,2)
 db.close()
})
