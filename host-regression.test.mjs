import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root=mkdtempSync(join(tmpdir(),'jusgo-v9-test-'))
process.env.TMS_HOME=root
process.env.TMS_UNIT_TEST='1'
for (const k of ['JUSLINK_KEY','JUSGO_KEY','SKY_KEY','FOURPL_KEY','AI_KEY','AI_MODEL','AI_URL']) delete process.env[k]
const {apply}=await import('./index.js')
const {rpc}=await import('./core.mjs')
test.after(()=>rmSync(root,{recursive:true,force:true}))
test('DSH host route requires defined request header and returns model text', async()=>{
 let route
 apply({connection:{fetch:{register:r=>route=r}},llm:{isModelInCatalog:async()=>true,async *stream(){yield {type:'text-delta',text:'{"reply":"test response"}'};yield {type:'finish',reason:{kind:'stop'}}}}})
 assert.equal(route.path,'/api/jusgo.v9')
 assert.equal((await route.fetch(new Request('https://local.invalid/api/jusgo.v9',{method:'POST'}))).status,403)
 let res=await route.fetch(new Request('https://local.invalid/api/jusgo.v9',{method:'POST',headers:{'x-jusgo-v9':'1','content-type':'application/json'},body:JSON.stringify({name:'host_chat',arguments:{question:'hello',provider:'test',model:'test'}})}))
 assert.equal((await res.json()).structuredContent.answer,'test response')
})
test('all three integrations fail explicitly without authorization',async()=>{
 for(const [name,args] of [['tms_4pl',{}],['tms_sky',{}],['tms_schedule',{pol:'CNSHA',pod:'USLAX',etd:'2027-01-01'}]]){
  let {result}=await rpc({method:'tools/call',params:{name,arguments:args}},{},'test')
  assert.equal(result.isError,true);assert.match(result.content[0].text,/尚未完成业务授权/)
 }
})
test('Generic connector plumbing with synthetic transport response',async()=>{
 const saved=global.fetch; const calls=[]
 try{
 global.fetch=async(url,options)=>{calls.push({url,options});return Response.json({data:{content:[],totalElements:0,totalPages:0}})}
 for(const [name,args] of [['tms_4pl',{}],['tms_sky',{}],['tms_schedule',{pol:'CNSHA',pod:'USLAX',etd:'2027-01-01'}]]){
  let {result}=await rpc({method:'tools/call',params:{name,arguments:args}},{JUSLINK_KEY:'unit-test-placeholder',CONNECTORS:Object.fromEntries(['tms_4pl','tms_sky','tms_schedule'].map(n=>[n,{url:'https://example.invalid/'+n,rowsPath:'data.content',totalPath:'data.totalElements',pagesPath:'data.totalPages',body:{port:'$pol'},fields:{}}]))},'test')
  assert.equal(result.isError,undefined);assert.deepEqual(result.structuredContent.rows,[])
 }
 assert.equal(calls.length,3);assert.ok(String(calls[0].url).includes('tms_4pl'));assert.ok(String(calls[1].url).includes('tms_sky'));assert.ok(String(calls[2].url).includes('tms_schedule'))
 assert.ok(calls.every(x=>x.options.redirect==='error'))
 }finally{global.fetch=saved}
})
test('MCP protocol metadata and follow-up complete/reopen',async()=>{
 const {handle}=await import('./local.mjs')
 const {result}=await handle({method:'tools/list',id:1});assert.equal(result.tools.length,12);assert.ok(result.tools.some(t=>t.name==='tms_booking_scope'));assert.equal(result.cacheScope,'private')
 const call=async(name,arguments_)=> (await handle({method:'tools/call',params:{name,arguments:arguments_}})).result
 let item=(await call('tms_follow',{ref:'UNIT-TEST',who:'test',what:'test',when:'2027-01-01T12:00'})).structuredContent.rows[0]
 for(const done of [true,false])assert.equal((await call('tms_check',{id:item.id,done})).structuredContent.rows[0].done,+done)
})
test('configured adapter strips unmapped business fields and refuses redirects',async()=>{
 const saved=global.fetch
 try{
 global.fetch=async(url,opts)=>{
 assert.equal(String(url),'https://example.invalid/read?page=2')
 assert.equal(opts.redirect,'error')
 assert.deepEqual(JSON.parse(opts.body),{search:'SYNTHETIC'})
 return Response.json({items:[{id:'SYNTHETIC',privateField:'must not leave adapter'}]})
 }
 const {result}=await rpc({method:'tools/call',params:{name:'tms_4pl',arguments:{number:'SYNTHETIC',page:2}}},{FOURPL_KEY:'synthetic-placeholder',CONNECTORS:{tms_4pl:{url:'https://example.invalid/read',query:{page:'$page'},body:{search:'$number'},rowsPath:'items',fields:{shipmentNo:'id'}}}},'test')
 assert.deepEqual(result.structuredContent.rows,[{shipmentNo:'SYNTHETIC',boxes:[]}])
 }finally{global.fetch=saved}
})
test('missing connector is never replaced with mock business data',async()=>{
 const {result}=await rpc({method:'tools/call',params:{name:'tms_4pl',arguments:{}}},{FOURPL_KEY:'synthetic-placeholder'},'test')
 assert.equal(result.isError,true);assert.match(result.content[0].text,/未配置本机业务连接/)
})
test('V9 UI uses connected ledger, task split, inline decision and matching embedded HTML',async()=>{
 const {readFileSync}=await import('node:fs')
 const vm=await import('node:vm')
 const html=readFileSync(new URL('./ui.html',import.meta.url),'utf8'),client=readFileSync(new URL('./client.js',import.meta.url),'utf8')
 assert.equal(JSON.parse(client.slice(client.indexOf('const html=')+11,client.indexOf(';\n\n function Panel'))),html)
 const app={innerHTML:''}, dialog={innerHTML:'',open:false,showModal(){this.open=true},close(){this.open=false}}
 const doc={querySelector(s){return s==='#app'?app:s==='dialog'?dialog:null},querySelectorAll(){return []},activeElement:null,body:{classList:{toggle(){}}}}
 const context=vm.createContext({document:doc,window:{},addEventListener(){},scrollTo(){},console})
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context)
 assert.match(app.innerHTML,/今日业务/);assert.doesNotMatch(app.innerHTML,/4PL|天眼|JusGO/);assert.match(app.innerHTML,/连接智链/);vm.runInContext('openAuth()',context);assert.match(dialog.innerHTML,/默认 API Key/);assert.match(dialog.innerHTML,/高级授权设置/);assert.doesNotMatch(dialog.innerHTML,/uat.env|业务连接描述|type="file"/);dialog.close();assert.match(app.innerHTML,/尚未获取业务数据/);assert.doesNotMatch(app.innerHTML,/业务场景<\/h2>/)
 vm.runInContext("nav=1;draw()",context);assert.doesNotMatch(app.innerHTML,/4PL|天眼|JusGO/);assert.match(app.innerHTML,/任务对话/);assert.match(app.innerHTML,/v9split/);assert.match(app.innerHTML,/业务查询/)
 vm.runInContext("chatCollapsed=true;draw()",context);assert.match(app.innerHTML,/v9split collapsed/);assert.match(app.innerHTML,/展开对话/)
 vm.runInContext("data.sky={rows:[{masterBillNo:'UNIT-TEST-001',milestoneName:'延误',polFiveCode:'CNSHA',podFiveCode:'USLAX'}],queriedAt:new Date().toISOString()};openRow('sky',0,2)",context)
 assert.match(app.innerHTML,/履约证据链/);assert.match(app.innerHTML,/缺失时效及费用依据/);assert.match(app.innerHTML,/加入持续跟进/);vm.runInContext('selectedOption=1;editingFollow=true;draw()',context);assert.match(app.innerHTML,/确认跟进/)
 await vm.runInContext("compare()",context);vm.runInContext("returnContext()",context);assert.match(app.innerHTML,/UNIT-TEST-001/);assert.match(app.innerHTML,/异常诊断与方案比选/)
 vm.runInContext("move(3)",context);assert.match(app.innerHTML,/跟进中心/);assert.match(app.innerHTML,/待检查/);assert.match(app.innerHTML,/全部跟进/)
})

test('fresh DSH install: default API key alone enables each real adapter mapping with synthetic HTTP transport',async()=>{
 const {connectorProfile}=await import('./connector-profile.mjs')
 let route
 apply({connection:{fetch:{register:r=>route=r}},llm:{}})
 const invoke=async(name,arguments_)=>await (await route.fetch(new Request('https://local.invalid/api/jusgo.v9',{method:'POST',headers:{'x-jusgo-v9':'1','content-type':'application/json'},body:JSON.stringify({name,arguments:arguments_})}))).json()
 const saved=global.fetch,calls=[]
 const set=(target,path,value)=>{if(!path)return;const parts=path.split('.');let x=target;for(const part of parts.slice(0,-1))x=x[part]??={};x[parts.at(-1)]=value}
 try{
  global.fetch=async(url,opts)=>{
   const u=new URL(url),pair=Object.entries(connectorProfile).find(([_,c])=>{const p=new URL(c.url);return u.origin===p.origin&&u.pathname===p.pathname})
   assert.ok(pair);const [name,c]=pair
   calls.push({name,auth:opts.headers.Authorization,method:opts.method,redirect:opts.redirect})
   const payload={};set(payload,c.rowsPath,[]);set(payload,c.totalPath,0);set(payload,c.pagesPath,0);set(payload,c.successPath,true)
   return Response.json(payload)
  }
  const auth=await invoke('host_auth_update',{keys:{JUSLINK_KEY:'synthetic-default-key'},remember:false})
  assert.equal(auth.structuredContent.configured.JUSLINK_KEY,true)
  assert.doesNotMatch(JSON.stringify(auth),/synthetic-default-key/)
  const args=[['tms_4pl',{}],['tms_sky',{kind:'MASTER_BILL',number:'SYNTHETIC'}],['tms_schedule',{pol:'CNSHA',pod:'USLAX',etd:'2027-01-01'}]]
  for(const [name,a] of args){const r=await invoke(name,a);assert.equal(r.isError,undefined);assert.deepEqual(r.structuredContent.rows,[])}
  assert.equal(calls.length,3);assert.ok(calls.every(c=>c.auth==='Bearer synthetic-default-key'&&c.method==='POST'&&c.redirect==='error'))
  await invoke('host_auth_update',{keys:{SKY_KEY:'synthetic-scope-key'},remember:false})
  await invoke('tms_sky',{});assert.equal(calls.at(-1).auth,'Bearer synthetic-scope-key')
  await invoke('host_auth_disconnect',{});const before=calls.length
  for(const [name,a] of args){const r=await invoke(name,a);assert.equal(r.isError,true)}
  assert.equal(calls.length,before)
 }finally{global.fetch=saved;await invoke('host_auth_disconnect',{})}
})

test('bare identifier bypasses model, queries correct type, auto-opens matched detail, and avoids false no-data',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm')
 const app={innerHTML:''},dialog={innerHTML:'',open:false,showModal(){this.open=true},close(){this.open=false}}
 const doc={querySelector(s){return s==='#app'?app:s==='dialog'?dialog:null},querySelectorAll(){return []},activeElement:null,body:{classList:{toggle(){}}}}
 const calls=[],fixture={masterBillNo:'TSTX1234567890',polFiveCode:'CNSHA',podFiveCode:'USLAX',milestoneName:'离港延误',boxes:[{containerNo:'TSTU1234567',milestoneName:'还空箱'}]}
 const window={hostCall:async p=>{calls.push(p);return {structuredContent:{rows:[fixture],queriedAt:new Date().toISOString(),total:1,pages:1,page:0}}}}
 const context=vm.createContext({document:doc,window,addEventListener(){},scrollTo(){},console})
 const html=readFileSync(new URL('./ui.html',import.meta.url),'utf8')
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context)
 await vm.runInContext("quick='TSTX1234567890';nav=1;type='schedule';converse()",context)
 assert.equal(calls.length,1);assert.equal(calls[0].name,'tms_sky');assert.equal(calls[0].arguments.kind,'MASTER_BILL');assert.equal(calls[0].arguments.number,'TSTX1234567890')
 assert.match(app.innerHTML,/履约证据链/);assert.match(app.innerHTML,/历史预警仍需核实/);assert.match(app.innerHTML,/TSTX1234567890/);assert.doesNotMatch(app.innerHTML,/未查到匹配记录/)
 vm.runInContext("switchTo('schedule');args.schedule.pol='';args.schedule.pod=''",context)
 await vm.runInContext("lookup()",context)
 assert.equal(calls.length,1);assert.match(app.innerHTML,/请填写有效的起运港、目的港和开船日/);assert.doesNotMatch(app.innerHTML,/请补充 pol/)
 const answer=vm.runInContext("renderAnswer('# 结果\\n**重点**\\n| 来源 | 数量 |\\n|---|---|\\n| tms_sky | 1 |\\n<script>alert(1)</script>')",context)
 assert.match(answer,/<h4>结果<\/h4>/);assert.match(answer,/<strong>重点<\/strong>/);assert.match(answer,/<table>/);assert.doesNotMatch(answer,/<script>|tms_sky/)
})
test('AI query result updates same business workspace and rejects contradictory zero result text',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm')
 const app={innerHTML:''},doc={querySelector:s=>s==='#app'?app:null,querySelectorAll:()=>[],activeElement:null,body:{classList:{toggle(){}}}}
 const row={masterBillNo:'TSTX1234567890',polFiveCode:'CNSHA',podFiveCode:'USLAX',milestoneName:'运输中'}
 const ctx=vm.createContext({document:doc,window:{hostCall:async()=>({structuredContent:{answer:'未找到记录（0条）',results:[{name:'tms_sky',args:{number:row.masterBillNo,kind:'MASTER_BILL'},data:{rows:[row],queriedAt:new Date().toISOString(),total:1,page:0,pages:1}}]}})},addEventListener(){},scrollTo(){},console})
 vm.runInContext(readFileSync(new URL('./ui.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],ctx)
 await vm.runInContext("quick='请查询这票货的最新进度';nav=1;type='schedule';converse()",ctx)
 assert.match(app.innerHTML,/TSTX1234567890/);assert.match(app.innerHTML,/已返回业务记录/);assert.doesNotMatch(app.innerHTML,/未找到记录/)
})

test('unsupported real scenarios are identified before either model or ocean query',async()=>{
 const {answer}=await import('./host.mjs')
 const {unsupportedScene}=await import('./capabilities.mjs')
 assert.equal(unsupportedScene('进口海运货物查船期'),'')
 for(const [q,scene] of [['空运分批 QA-110011','air'],['123-12345678','air'],['进口放行 QA-110011','import']]){
  const llm={isModelInCatalog(){throw Error('must not ask model')}}
  assert.equal((await answer(llm,{question:q})).unavailable,scene)
  const {result}=await rpc({method:'tools/call',params:{name:'tms_chat',arguments:{question:q}}},{},'test')
  assert.equal(result.structuredContent.unavailable,scene);assert.deepEqual(result.structuredContent.results,[])
 }
 const {result}=await rpc({method:'tools/call',params:{name:'tms_sky',arguments:{number:'123-12345678'}}},{},'test')
 assert.match(result.content[0].text,/不能使用海运数据替代/)
})
test('diagnostic invokes bounded read-only queries and redacts actual identifiers and error messages',async()=>{
 const {verify}=await import('./verify.mjs')
 const calls=[],ship='QA-PRIVATE-SHIP',bill='QA-PRIVATE-BILL'
 const report=await verify(async(n,a)=>{
  calls.push([n,a])
  if(n==='tms_4pl')return {rows:[{shipmentNo:ship,private:'QA-SECRET'}]}
  if(n==='tms_sky')return {rows:[{masterBillNo:bill,polFiveCode:'CNSHA',podFiveCode:'USLAX'}]}
  throw Error('QA-SECRET')
 },{version:'qa',platform:'darwin',now:new Date('2027-01-01T00:00:00Z')})
 assert.equal(calls.length,5);assert.ok(calls.every(([n])=>['tms_4pl','tms_sky','tms_schedule'].includes(n)))
 assert.equal(report.overall,'blocked');assert.equal(report.checks.filter(c=>c.status==='pass').length,4);assert.equal(report.checks.filter(c=>c.status==='fail').length,1)
 assert.doesNotMatch(JSON.stringify(report),/QA-PRIVATE|QA-SECRET|CNSHA|USLAX/)
 assert.equal(report.checks.find(c=>c.name==='进口放行').status,'blocked')
})
test('host verification is explicitly triggered and sends only neutral model connection probe',async()=>{
 let route,request
 apply({connection:{fetch:{register:r=>route=r}},llm:{isModelInCatalog:async()=>true,async *stream(r){request=r;yield {type:'text-delta',text:'JUSGO_QA_OK'};yield {type:'finish',reason:{kind:'stop'}}}}})
 const res=await route.fetch(new Request('https://local.invalid/api/jusgo.v9',{method:'POST',headers:{'x-jusgo-v9':'1','content-type':'application/json'},body:JSON.stringify({name:'host_verify',arguments:{provider:'test',model:'test'}})}))
 const {structuredContent:r}=await res.json()
 assert.equal(r.platform,process.platform);assert.equal(r.overall,'blocked');assert.equal(r.checks.find(c=>c.name==='DSH 当前模型').status,'pass');assert.equal(r.checks.at(-1).status,'blocked')
 assert.equal(request.messages[0].content[0].text,'仅回复 JUSGO_QA_OK，不输出其他内容。')
 assert.ok(r.checks.some(c=>c.status==='fail'))
})
test('DSH diagnostic checks a real bill candidate without implying a tenant match or logging the bill',async()=>{
 const {verify}=await import('./verify.mjs')
 for(const scenario of ['candidate','empty','failure']){
  const report=await verify(async(n,a)=>{
   if(n==='tms_4pl')return {rows:[{masterBill:'QA-PRIVATE-BILL'}]}
   if(!a.number)return {rows:[]}
   if(scenario==='failure')throw Error('QA-PRIVATE-FAIL')
   return {rows:scenario==='empty'?[]:[{masterBillNo:'QA-PRIVATE-BILL'}]}
  },{version:'qa'})
  assert.equal(report.checks.find(c=>c.name==='跨来源 · 主提单候选').status,({candidate:'pass',empty:'blocked',failure:'fail'})[scenario])
  assert.equal(report.checks.find(c=>c.name==='跨来源同票同租户').status,'blocked')
  assert.doesNotMatch(JSON.stringify(report),/QA-PRIVATE/)
 }
})
test('tenant sea dictionary priority, exact detail fallback, isolation and safe outages',async()=>{
 const {queryConnector}=await import('./connector.mjs')
 const {connectorProfile}=await import('./connector-profile.mjs')
 const saved=global.fetch,gets=[]
 try{
 global.fetch=async(url,o)=>{
  if(o.method==='POST')return Response.json({success:true,data:{content:['QA_A','QA_B','QA_C','QA_D'].map(currentMilestoneCode=>({currentMilestoneCode,transportInfo:{transportModeCode:'TPM_SEA'},milestones:[{code:'QA_C',name:'详情节点'},{code:'QA_OTHER',name:'不匹配'}]})),totalElements:4,totalPages:1}})
  gets.push([String(url),o])
  if(o.headers.Authorization==='Bearer unavailable')return new Response(null,{status:403})
  const container=String(url).endsWith('4PL_TPM_CONTAINER/milestones')
  return Response.json({success:true,data:container?[{code:'QA_A',name:'集装箱节点'}]:[{code:'QA_A',name:'海运节点'},{code:'QA_B',name:'船舶节点'}]})
 }
 const run=key=>queryConnector('tms_4pl',{}, {CONNECTORS:connectorProfile,FOURPL_KEY:key})
 const a=await run('first')
 assert.deepEqual(a.rows.map(x=>x.milestoneName),['集装箱节点','船舶节点','详情节点',undefined])
 assert.equal(gets.length,2)
 assert.ok(gets.every(([u,o])=>u.includes('/tenants/me/groups/4PL_TPM_')&&o.method==='GET'&&o.redirect==='error'&&o.headers.clientId==='juslink_4pl_spm_app'))
 const b=await run('unavailable')
 assert.deepEqual(b.rows.map(x=>x.milestoneName),[undefined,undefined,'详情节点',undefined])
 assert.doesNotMatch(JSON.stringify(b),/unavailable|不匹配/)
 }finally{global.fetch=saved}
})
