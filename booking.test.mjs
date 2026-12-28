import test from 'node:test'
import assert from 'node:assert/strict'
import {booking,verifyScope,operations,bookingToken} from './booking.mjs'
import {rpc} from './core.mjs'
import {createAuth} from './auth.mjs'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const keys={JUSGO_KEY:'fixture-jusgo',JUSLINK_KEY:'fixture-default',FOURPL_KEY:'fixture-other'}
const ok=data=>Response.json({success:true,data})
const call=(operation,params={},env=keys)=>booking({operation,input:JSON.stringify(params)},env)
const page=(orderNumber='BK-TEST',totalElements=3)=>({content:[{orderNumber,id:'987654321012345678'}],totalElements,totalPages:1})
const ui=hostCall=>{
 const app={},dialog={showModal(){this.open=true},close(){this.open=false}}
 const ctx=vm.createContext({document:{querySelector:s=>s==='#app'?app:s==='dialog'?dialog:null,querySelectorAll:()=>[]},window:{hostCall},addEventListener(){},scrollTo(){}})
 vm.runInContext(readFileSync(new URL('./ui.html',import.meta.url),'utf8').match(/<script>([\s\S]+?)<\/script>/)[1],ctx)
 return {exec:code=>vm.runInContext(code,ctx),app,dialog}
}
test('one JusGO credential serves both booking and sailing; default only when unconfigured',async t=>{
 const reqs=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{reqs.push([url,o]);return ok(page())})
 const a=createAuth(null,{available:false})
 a.update({keys:{...keys,JUSGO_KEY:'Bearer '+keys.JUSGO_KEY}})
 for(const [name,args] of [['tms_schedule',{pol:'CNSHA',pod:'AUMEL',etd:'2027-02-01'}],['tms_orders',{number:'BK-TEST'}]]){
  const {result}=await rpc({id:1,method:'tools/call',params:{name,arguments:args}},a.config())
  assert.equal(result.isError,undefined)
 }
 assert.equal(reqs.length,2)
 for(const [,opt] of reqs){assert.equal(opt.headers.Authorization,'Bearer '+keys.JUSGO_KEY);assert.equal(opt.headers.clientId,'jus_go');assert.equal(opt.redirect,'error')}
 assert.equal(reqs[1][0],'https://uat.jusda.cloud/api/ai-booking-collaboration/booking-orders/search?page=0&size=10')
 assert.deepEqual(JSON.parse(reqs[1][1].body),{orderNumber:'BK-TEST'})
 a.update({clear:['JUSGO_KEY']})
 await booking({},a.config())
 assert.equal(reqs[2][1].headers.Authorization,'Bearer '+keys.JUSLINK_KEY)
 a.disconnect()
 await assert.rejects(booking({},a.config()),/JusGO/)
 await assert.rejects(booking({},{FOURPL_KEY:keys.FOURPL_KEY,SKY_KEY:keys.FOURPL_KEY}),/JusGO/)
 assert.equal(reqs.length,3)
})
test('scope checks independent counts and exact match; never treats empty scope or errors as verified',async t=>{
 let reported=3,failCount=false
 t.mock.method(globalThis,'fetch',async url=>url.includes('status-count')?failCount?new Response(null,{status:403}):ok({totalCount:reported}):ok(page()))
 assert.equal((await verifyScope(keys,'BK-TEST')).verified,true)
 assert.equal((await verifyScope(keys,'BK-OTHER')).verified,false)
 assert.equal((await verifyScope(keys)).historyMatch,null)
 reported=4;assert.equal((await verifyScope(keys)).consistent,false)
 failCount=true;assert.equal((await verifyScope(keys)).statusTotal,null)
})
test('wrong key and unexpected response shapes do not become zero orders or expose secret',async t=>{
 let r
 t.mock.method(globalThis,'fetch',async()=>r)
 for(const body of [{success:false,errorCode:keys.JUSGO_KEY},{success:true,data:null},{data:{}},{success:true,data:{content:[]}}]){
  r=Response.json(body);await assert.rejects(booking({},keys),e=>e.message.startsWith('UAT')&&!e.message.includes(keys.JUSGO_KEY))
 }
 r=new Response(null,{status:401});await assert.rejects(booking({},keys),/授权/)
 r=ok({content:[],totalElements:0});assert.equal((await booking({},keys)).total,0)
 r=new Response('{"success":true,"data":{"content":[{"id":987654321012345678,"password":"private"}],"totalElements":1}}')
 assert.deepEqual((await booking({},keys)).rows,[{id:'987654321012345678'}])
})
test('requirements use bookingOrderNo and page in query; missing API cannot silently become order count',async t=>{
 let published=true,seen
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url.includes('api-docs'))return Response.json({paths:published?{'/booking-requirements/page-search':{post:{summary:'订舱需求'}}}:{'/booking-orders/search':{post:{}}}})
  seen=[url,JSON.parse(o.body)];return ok(page())
 })
 await call('pageSearch_2',{query:{page:2,size:4},body:{orderNumber:'BK-TEST'}})
 assert.match(seen[0],/booking-requirements\/page-search\?page=2&size=4$/)
 assert.deepEqual(seen[1],{bookingOrderNo:'BK-TEST'})
 published=false;await assert.rejects(call('pageSearch_2'),/不能用订舱单总数/)
 await assert.rejects(call('pageSearch_2',{body:{requirementNo:'TEST'}}),/不支持/)
})
test('write operations are preview-only; no network requests for invalid paths or previews',async t=>{
 const spy=t.mock.method(globalThis,'fetch',async()=>{throw Error()})
 for(const [op,[,,write]] of Object.entries(operations))if(write){
  const p=await call(op,{path:{id:'43',receiptId:'23'},body:{}})
  assert.equal(p.sent,false);assert.equal(p.preview,true)
 }
 await assert.rejects(call('listReceipts',{path:{bookingOrderId:'../unsafe'}}))
 await assert.rejects(call('getBookingResult',{query:{bookingOrderId:'4',shipmentId:'2'}}))
 assert.equal(spy.mock.callCount(),0)
})
test('workbench uses saved JusGO auth directly, renders receipts and resets booking context',async()=>{
 const row={id:'987654321012345678',orderNumber:'BK-TEST',shipperName:'<test>'}
 const seen=[]
 const {exec,app,dialog}=ui(async p=>{
  seen.push(p)
  const list={rows:[row],page:0,pages:1,total:1}
  return {structuredContent:p.name==='tms_booking_scope'?{list,match:list,total:1,statusTotal:1,consistent:true,historyMatch:true}:{title:'回执',rows:[{receiptType:'QA-reply'}]}}
 })
 exec('enterBooking()')
 assert.equal(dialog.open,true);assert.match(dialog.innerHTML,/key-JUSGO_KEY/);assert.equal(seen.length,0)
 dialog.close();await exec("authState.configured.JUSGO_KEY=true;quick='查一下订舱单 BK-TEST';ask()")
 assert.equal(dialog.open,false);assert.equal(seen[0].arguments.number,'BK-TEST')
 assert.match(app.innerHTML,/单号命中/);assert.match(app.innerHTML,/&lt;test&gt;/)
 await exec("bookDetail(0,'listReceipts')")
 assert.match(app.innerHTML,/QA-reply/)
 assert.equal(JSON.parse(seen[1].arguments.input).path.bookingOrderId,row.id)
 exec('bookPlan(24)');assert.match(app.innerHTML,/确认保存/)
 exec('resetAuthorizedContext()')
 assert.doesNotMatch(app.innerHTML,/BK-TEST/)
 assert.equal(exec('bk.row'),undefined)
})
test('draft keeps 4PL separate, filters ETD inclusively and only previews mail',async()=>{
 const calls=[]
 const {exec,app}=ui(async p=>{
  calls.push(p)
  return {structuredContent:{pages:1,rows:['01','02','09','16','17'].map(day=>({polCode:'CNSHA',podCode:'AUMEL',etd:'2027-02-'+day,vessel:'V'+day}))}}
 })
 exec("active={k:'4pl',r:{shipmentNo:'QA-ONLY',originStandardCode:'CNSHA',destinationStandardCode:'AUMEL',etd:'2027-02-09'}};bookingFromActive()")
 assert.match(app.innerHTML,/未关联跨系统运单/);assert.equal(exec('bk.request.shipmentNo'),undefined)
 await exec("Object.assign(bk.request,{company:'QA',cargo:'TEST',boxes:'1×40HQ'});matchSailing()")
 assert.equal(calls[0].arguments.etd,'2027-02-02')
 assert.equal(exec('bk.sailings.length'),3)
 exec('bk.selected=bk.sailings[0];previewBooking()')
 assert.match(app.innerHTML,/邮件草稿 · 未发送/);assert.equal(calls.length,1)
})
test('booking response cannot repopulate data after a logout',async()=>{
 let finish
 const {exec,app}=ui(()=>new Promise(ok=>{finish=ok}))
 const pending=exec('authState.configured.JUSLINK_KEY=true;enterBooking()')
 exec('resetAuthorizedContext()')
 finish({structuredContent:{list:{rows:[{orderNumber:'BK-EXPIRED'}]}}});await pending
 assert.equal(exec('bk.result'),undefined);assert.doesNotMatch(app.innerHTML,/BK-EXPIRED/)
})

test('home booking conversation stays on workbench, never inherits a previously viewed shipment or calls the model',async()=>{
 for(const text of ['可以创建订舱吗','请帮我订舱','我要订一票海运出口','新建订舱单','发起订舱','我想订舱，起运港 CNSHA，目的港 USLAX']){
  const calls=[]
  const {exec,app}=ui(async p=>{calls.push(p.name);return {structuredContent:{answer:'不支持',results:[]}}})
  exec("data['4pl']={rows:[{shipmentNo:'QA-OLD'}]};openRow('4pl',0);move(0)")
  await exec('quick='+JSON.stringify(text)+';ask()')
  assert.equal(exec('nav'),0,text)
  assert.equal(exec('active'),null)
  assert.deepEqual(calls,[])
  assert.match(app.innerHTML,/海运出口需求/)
  assert.doesNotMatch(app.innerHTML,/QA-OLD|履约证据链|不支持/)
 }
})
test('a generic message stays on home even if model attaches an unrelated single result with an invented identifier',async()=>{
 const {exec,app}=ui(async()=>({structuredContent:{answer:'已收到问题',results:[{name:'tms_4pl',args:{number:'QA-IMPLICIT'},data:{rows:[{shipmentNo:'QA-IMPLICIT'}],total:1}}]}}))
 await exec("quick='你好';ask()")
 assert.equal(exec('nav'),0);assert.equal(exec('active'),null)
 assert.match(app.innerHTML,/已收到问题/);assert.doesNotMatch(app.innerHTML,/QA-IMPLICIT|履约证据链/)
})
test('read only booking shows capability before fields and fills a request in two turns',async()=>{
 const {exec,app}=ui(async()=>{throw Error('unexpected call')})
 exec("authState={configured:{JUSGO_KEY:true},bookingWrite:false};quick='帮我订舱，上海到洛杉矶';ask()")
 assert.ok(app.innerHTML.indexOf('当前只读')<app.innerHTML.indexOf('海运出口需求'))
 assert.doesNotMatch(app.innerHTML,/核对并创建草稿|确认提交并允许/)
 exec("bk.note='货主：示例公司，货物：家具，2027-02-10 出货，2×40HQ';supplement()")
 assert.deepEqual(JSON.parse(exec('JSON.stringify(bk.request)')),{company:'示例公司',pol:'CNSHA',pod:'USLAX',cargo:'家具',date:'2027-02-10',boxes:'2×40HQ'})
 assert.match(app.innerHTML,/六项信息已填写/)
})
test('separate cargo ready and target dates; no inherited operations after data change',async()=>{
 const calls=[]
 const {exec,app}=ui(async p=>{calls.push(p);return {structuredContent:{pages:1,rows:[{polCode:'CNSHA',podCode:'USLAX',etd:'2027-02-24',vessel:'QA'}]}}})
 await exec("quick='帮我订舱，Shanghai 到 Los Angeles';ask()")
 assert.equal(exec('bk.request.pod'),'USLAX')
 await exec("Object.assign(bk.request,{date:'2027-02-02',etd:'2027-02-24'});matchSailing()")
 assert.equal(calls[0].arguments.etd,'2027-02-17')
 assert.equal(exec('bk.sailings.length'),1)
 assert.match(app.innerHTML,/优先核对/)
 exec("bk.review={};bk.selected=bk.sailings[0];changeRequest('etd','2027-02-25')")
 assert.equal(exec('bk.review||bk.selected||bk.sailings'),null)
})
test('no fabricated send time; use only verified send timestamp',()=>{
 const {exec}=ui(async()=>{})
 exec("bk.row={orderNumber:'QA'};bookPlan(24)")
 assert.equal(exec('draft.when'),'')
 exec("watches=[{number:'QA',sent:'2027-01-01T12:00:00+08:00',issues:{}}];bookPlan(48)")
 assert.equal(exec('draft.when'),'2027-01-03T12:00')
})
test('quote ranking requires complete like-for-like evidence',()=>{
 const {exec}=ui()
 exec("const offers=[1,2].map(n=>({transitTime:n,offset:0,isTransit:0,quote:{currency:'USD',basis:'all',amount:300-100*n}}))")
 assert.equal(exec("sort19(offers,'cost')[0].transitTime"),2)
 assert.equal(exec("sort19(offers,'time')[0].transitTime"),1)
 for(const change of ["offers[1].quote.currency='EUR'","offers[1].quote.currency='USD';offers[1].quote.basis='partial'","delete offers[1].quote"]){
  exec(change)
  assert.equal(exec('comparable19(offers)'),false)
  assert.equal(exec("sort19(offers,'cost')[0].transitTime"),1)
 }
})

test('booking reuses the approved host UAT token before the shared JusLink key',async t=>{
 const reqs=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{reqs.push([String(url),o]);return ok(page())})
 const bookingEnv={JUSGO_BOOKING_UAT_TOKEN:'fixture-host-booking',JUSLINK_KEY:'fixture-default'}
 await booking({},bookingEnv)
 assert.equal(reqs[0][1].headers.Authorization,'Bearer fixture-host-booking')
 reqs.length=0
 // An explicitly configured JusGO key keeps the highest priority.
 await booking({},{JUSGO_KEY:'fixture-jusgo',JUSGO_BOOKING_UAT_TOKEN:'fixture-host-booking',JUSLINK_KEY:'fixture-default'})
 assert.equal(reqs[0][1].headers.Authorization,'Bearer fixture-jusgo')
 reqs.length=0
 // Without any credential the readable error is unchanged.
 await assert.rejects(booking({},{FOURPL_KEY:'x'}),/JusGO/)
 // bookingToken reports a masked source only, never the raw credential.
 const token=bookingToken({JUSGO_BOOKING_UAT_TOKEN:'fixture-host-booking'})
 assert.equal(token.source,'host:JUSGO_BOOKING_UAT_TOKEN')
 assert.match(token.fingerprint,/^[0-9a-f]{12}$/)
 assert.notEqual(token.fingerprint,'fixture-host-booking')
 assert.equal(bookingToken({}),null)
 // Booking write policy accepts the reused host token and explicit host lockdown wins.
 const policy=(await import('./booking-actions.mjs')).panelPolicy
 assert.equal(policy({JUSGO_BOOKING_UAT_TOKEN:'fixture-host-booking'},undefined),'confirm')
 assert.equal(policy({JUSLINK_KEY:'fixture-default'},undefined),'confirm')
 assert.equal(policy({JUSGO_BOOKING_UAT_TOKEN:'fixture-host-booking'},'0'),'blocked')
 assert.equal(policy({},undefined),'connect')
})

test('booking dates serialize as Beijing LocalDateTime without offset, matching UAT contract',async t=>{
 const {draftBody}=await import('./booking-actions.mjs')
 const body=draftBody({company:'QA货主',pol:'cnsha',pod:'USLAX',date:'2027-01-05',cargo:'QA货物',boxes:'2×40HQ'},
  {polCode:'CNSHA',podCode:'USLAX',etd:'2027-01-05T00:00+08:00',eta:'2027-01-21T00:00+08:00',vessel:'V',voyage:'V1',scac:'EGLV'})
 assert.equal(body.cargoReadyDate,'2027-01-05T00:00:00')
 assert.equal(body.etd,'2027-01-05T00:00:00')
 assert.equal(body.eta,'2027-01-21T00:00:00')
 assert.ok(!JSON.stringify(body).includes('+08:00'))
 const naive=draftBody({company:'QA货主',pol:'CNSHA',pod:'USLAX',date:'2027-01-06',cargo:'QA货物',boxes:'40HQ×1'},
  {polCode:'CNSHA',podCode:'USLAX',etd:'2027-01-06 03:00',vessel:'V',voyage:'V2'})
 assert.equal(naive.etd,'2027-01-06T03:00')
 assert.equal(naive.cargoReadyDate,'2027-01-06T00:00:00')
})
test('empty list probes legacy service defaults without switching identities or replacing counts',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  calls.push([url,o.headers.Authorization])
  return ok(url.includes('status-count')?{totalCount:0}:url.includes('?')?{content:[],totalElements:0,totalPages:0}:page())
 })
 const r=await verifyScope(keys)
 assert.equal(r.total,0);assert.equal(r.diagnostic.serviceTotal,3)
 assert.equal(r.verified,false);assert.equal(calls.length,3)
 assert.ok(calls.every(x=>x[1]==='Bearer '+keys.JUSGO_KEY))
 assert.equal(calls.at(-1)[0].endsWith('/booking-orders/search'),true)

test('create draft carries the forwarder as a forwarders list entry',async t=>{
 const {bookingActions}=await import('./booking-actions.mjs')
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  calls.push([String(url),typeof o?.body==='string'?o.body:'{}'])
  if(String(url).includes('forwarder-companies/detail'))return ok({id:'6081726811340369920',companyName:'测试货代',email:'qa-test@example.invalid',collaborationMode:'EMAIL_COLLABORATION'})
  return ok(page())})
 const env={JUSGO_KEY:'fixture-jusgo'}
 const actions=bookingActions({getConfig:()=>env})
 const request={company:'QA货主',pol:'CNSHA',pod:'USLAX',date:'2027-01-05',cargo:'QA货物',boxes:'2×40HQ'}
 const review=await actions.run('host_booking_review',{action:'create',request,sailing:{polCode:'CNSHA',podCode:'USLAX',etd:'2027-01-05',vessel:'V',voyage:'E1'},forwarderId:'6081726811340369920'})
 assert.equal(review.enabled,true)
 assert.equal(review.action,'create')
 const committed=await actions.run('host_booking_commit',{confirm:true,action:'create',ticket:review.ticket})
 assert.equal(committed.action,'create')
 const create=calls.find(([u])=>u.includes('booking-orders/create'))
 assert.ok(create,'create请求未发出')
 // Assert the exact wire payload: int64 is a JSON number, delegates live in forwarders.
 const src=create[1]
 assert.ok(src.includes('"forwarders":[{"forwarderId":6081726811340369920,"forwarderName":"测试货代","emailToForwarder":"qa-test@example.invalid"}]'),'create 载荷 forwarders 列表不正确')
 const slash=String.fromCharCode(92)
 assert.ok(!new RegExp('"forwarderId":"'+slash+'d{10,}"').test(src),'64 位 ID 不得以字符串发送')
 assert.ok(src.includes('"submit":false'))
})

test('submit resolves the delegate from the forwarders list when draft top-level contact is null',async t=>{
 const {bookingActions}=await import('./booking-actions.mjs')
 const key='987654321012345678'
 const row={id:key,status:'DRAFT',orderNumber:'BK-QA',forwarderId:null,forwarderName:null,emailToForwarder:null,
  forwarders:[{forwarderId:'123456789012345678',forwarderName:'Partner',email:'qa@example.invalid',ccEmails:'',contactPerson:'P',contactPhone:'1',id:'1',lastSendTime:null,quoteStatus:'NOT_QUOTED',status:null}],
  emailCc:null,attachments:null,containers:[]}
 const writes=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  const path=new URL(url).pathname
  if(path.endsWith('/forwarder-companies/detail/123456789012345678'))return Response.json({success:true,data:{id:'123456789012345678',companyName:'Partner',email:'qa@example.invalid',collaborationMode:'EMAIL_COLLABORATION'}})
  if(path.endsWith('/booking-orders/'+key))return Response.json({success:true,data:row})
  writes.push([path,o])
  if(path.endsWith('create'))return new Response('{"success":true,"data":1}')
  if(path.endsWith('/booking-orders/search'))return Response.json({success:true,data:{totalElements:0,content:[]}})
  throw Error('unknown route')
 })
 const actions=bookingActions({getConfig:()=>({JUSGO_KEY:'fixture-jusgo'})})
 const review=await actions.run('host_booking_review',{action:'submit',id:key,number:'BK-QA'})
 assert.equal(review.enabled,true)
 assert.equal(review.action,'submit')
 assert.equal(review.review.emailToForwarder,'qa@example.invalid')
 const committed=await actions.run('host_booking_commit',{confirm:true,action:'submit',ticket:review.ticket})
 assert.equal(committed.action,'submit')
 assert.equal(writes.filter(([p])=>p.endsWith('/submit')).length,1,'提交只允许一条 POST /submit')
>>>>>>> a53257b (test.19: switch the UAT create contract to the forwarders list, resolve draft delegates from the list before first dispatch)
})
