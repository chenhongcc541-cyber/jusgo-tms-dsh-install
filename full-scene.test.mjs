import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import vm from 'node:vm'
const html=readFileSync(new URL('./ui.html',import.meta.url),'utf8')
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1]
const make=(hostCall)=>{
 const app={innerHTML:''},dialog={innerHTML:'',open:false,showModal(){this.open=true},close(){this.open=false}}
 const ctx=vm.createContext({document:{querySelector:s=>s==='#app'?app:s==='dialog'?dialog:null,querySelectorAll:()=>[],activeElement:null,body:{classList:{toggle(){}}}},window:{hostCall},addEventListener(){},scrollTo(){},console})
 vm.runInContext(script,ctx)
 return {run:s=>vm.runInContext(s,ctx),html:()=>app.innerHTML,dialog}
}
const bill='QATEST987654321',box='QATX1234567'
const track={masterBillNo:bill,polFiveCode:'CNSHA',podFiveCode:'USLAX',milestoneName:'起运港离港延误',boxes:[{containerNo:box,milestoneName:'还空箱'}]}
const row={shipmentNo:'QA-ORDER-10001',masterBill:bill,originStandardCode:'CNSHA',destinationStandardCode:'USLAX',currentMilestoneCode:'RCVE'}
const sailing={vessel:'QA VESSEL',voyage:'V001',polCode:'CNSHA',podCode:'USLAX',etd:'2027-01-01',eta:'2027-01-20',isTransit:0}
const result=(rows,total=rows.length,pages=1,page=0)=>({structuredContent:{rows,total,pages,page,queriedAt:new Date().toISOString()}})
test('workbench loads live-adapter-shaped data, sorts risk, distinguishes historical risk, and excludes reference schedules from shipment count',async()=>{
 const ui=make(async p=>result(p.name==='tms_sky'?[track,{...track,masterBillNo:'QA-LATE',boxes:[]}]:p.name==='tms_4pl'?[row]:[]))
 await ui.run('refresh()')
 assert.match(ui.html(),/已加载业务<\/span><strong>3<\/strong>/)
 assert.match(ui.html(),/已还空/);assert.doesNotMatch(ui.html(),/历史预警/)
 assert.ok(ui.html().indexOf('QA-LATE')<ui.html().indexOf(row.shipmentNo))
 ui.run("data.schedule={rows:[{vessel:'QA VESSEL'}]};draw()")
 assert.match(ui.html(),/已加载业务<\/span><strong>3<\/strong>/)
 ui.run('ledgerFilter=1;draw()')
 assert.doesNotMatch(ui.html(),/QA-ORDER-10001|QATEST987654321/);assert.match(ui.html(),/QA-LATE/)
})
test('identifier mentioned in Chinese routes to exact data query, not model; box uses container filter',async()=>{
 let calls=[]
 const ui=make(async p=>{calls.push(p);return result([track])})
 await ui.run("quick='查询 "+bill+" 的在途进度';converse()")
 assert.equal(calls[0].name,'tms_sky');assert.equal(calls[0].arguments.number,bill)
 assert.match(ui.html(),/履约证据链/);assert.match(ui.html(),/历史预警 · 起运港离港延误/)
 await ui.run("quick='"+box+"';converse()")
 assert.equal(calls.at(-1).arguments.kind,'CONTAINER')
})
test('multiple matching business objects stay as list and require selection',async()=>{
 const ui=make(async()=>result([track,{...track,boxes:[]}]))
 await ui.run("quick='"+bill+"';converse()")
 assert.match(ui.html(),/找到 2 条编号匹配记录/)
 assert.equal(ui.run('active'),null)
})
test('schedule automatically queries current ports, checks mode and returns original decision context',async()=>{
 const calls=[],ui=make(async p=>{calls.push(p);return result([sailing])})
 ui.run("data.sky="+JSON.stringify({rows:[track],queriedAt:new Date().toISOString()})+";openRow('sky',0,2);decisionGoal='cost';selectedOption=1;editingFollow=true;draft.who='QA';args.sky.number='FILTER-123'")
 await ui.run('compare()')
 assert.equal(calls.length,1);assert.equal(calls[0].name,'tms_schedule');assert.equal(calls[0].arguments.pol,'CNSHA');assert.equal(calls[0].arguments.pod,'USLAX')
 assert.match(ui.html(),/QA VESSEL/);assert.match(ui.html(),/返回原业务/)
 ui.run('returnContext()')
 assert.equal(ui.run('active.r.masterBillNo'),bill);assert.equal(ui.run('decisionGoal'),'cost');assert.equal(ui.run('selectedOption'),1);assert.equal(ui.run('draft.who'),'QA');assert.equal(ui.run('args.sky.number'),'FILTER-123')
 assert.match(ui.html(),/确认跟进/)
})
test('decision list isolates recognizable risks and preference changes never fabricate recommendation',async()=>{
 const ui=make(async()=>result([]))
 ui.run("data.sky="+JSON.stringify({rows:[{...track,boxes:[]},{...track,masterBillNo:'OTHER-001',milestoneName:'运输中'},track]})+";nav=2;draw()")
 assert.match(ui.html(),/当前页 1 条异常/);assert.doesNotMatch(ui.html(),/OTHER-001/)
 ui.run("openRow('sky',0,2);decisionGoal='time';draw()")
 assert.match(ui.html(),/未确认舱位/);assert.match(ui.html(),/暂不自动推荐/)
 assert.match(ui.html(),/disabled onclick="editingFollow=true/)
})
test('follow-up cannot save an incomplete plan; select, cancel, save, complete and reopen',async()=>{
 const calls=[],task={id:'QA-TASK',ref:bill,who:'QA',what:'核实',due:'2027-01-01T10:00',updated:'2026-12-25T10:00:00Z',done:0,events:[{kind:'created',at:'2026-12-25T10:00:00Z'}]}
 const ui=make(async p=>{calls.push(p);return result([{...task,done:p.name==='tms_check'?Number(p.arguments.done):0,events:[...task.events,...(p.name==='tms_check'?[{kind:p.arguments.done?'completed':'reopened',at:'2026-12-25T10:10:00Z'}]:[])]}])})
 ui.run("data.sky="+JSON.stringify({rows:[track]})+";openRow('sky',0,2);selectedOption=0;editingFollow=true")
 await ui.run('saveTask()');assert.equal(calls.length,0);assert.match(ui.html(),/请填写跟进角色、检查时间及核实事项/)
 ui.run("editingFollow=false;draw()");assert.doesNotMatch(ui.html(),/确认跟进/)
 ui.run("editingFollow=true;draft.when='2027-01-01T10:00';draft.who='QA';draft.what='核实';draw()")
 await ui.run('saveTask()');assert.equal(calls[0].name,'tms_follow');assert.match(ui.html(),/已保存跟进计划/)
 await ui.run("saveTask('QA-TASK',true)");assert.match(ui.html(),/重新打开/);assert.match(ui.html(),/完成本次检查不会直接解除业务风险/)
 await ui.run("saveTask('QA-TASK',false)");assert.match(ui.html(),/重新打开检查/);assert.match(ui.html(),/完成本次检查/)
})
test('invalid date and same-port schedule never fetch; error differs from zero rows',async()=>{
 let count=0
 const ui=make(async()=>{count++;return {isError:true,content:[{text:'服务端连接失败或超时'}]}})
 ui.run("type='schedule';nav=1;args.schedule={pol:'CNSHA',pod:'CNSHA',etd:'2027-02-30',mode:'all'}")
 await ui.run('lookup()');assert.equal(count,0);assert.match(ui.html(),/有效的起运港/)
 ui.run("type='sky'")
 await ui.run("query('sky')");assert.equal(count,1);assert.match(ui.html(),/服务端连接失败或超时/);assert.doesNotMatch(ui.html(),/暂无匹配记录/)
})
test('backend task event history is local, owner-scoped and idempotent',async()=>{
 const temp=mkdtempSync(join(tmpdir(),'v9-qa-history-'));process.env.TMS_HOME=temp;process.env.TMS_UNIT_TEST='1'
 try{
  const {handle}=await import('./local.mjs')
  const invoke=async(name,arguments_) => (await handle({method:'tools/call',params:{name,arguments:arguments_}})).result
  let created=await invoke('tms_follow',{ref:'QA-ONLY-LOCAL',who:'QA',what:'test',when:'2027-01-01T09:00'})
  const id=created.structuredContent.rows[0].id
  for(let done of [true,true,false]){const r=await invoke('tms_check',{id,done});assert.equal(r.structuredContent.rows[0].done,+done)}
  const r=await invoke('tms_tasks',{});assert.deepEqual(r.structuredContent.rows[0].events.map(e=>e.kind),['reopened','completed','created'])
  const bad=await invoke('tms_follow',{ref:'QA',who:'QA',what:'test',when:'2027-02-30T10:00'})
  assert.equal(bad.isError,true)
 }finally{rmSync(temp,{recursive:true,force:true})}
})

test('compact composer keeps input and controls on two rows in home and workspace; settings are on demand',()=>{
 const ui=make(async()=>result([]))
 ui.run("updateModels([{label:'跟随 DSH 当前会话'},{label:'测试模型 A'}]);quick='待编辑问题';draw()")
 for(const pg of [0,1,2]){
  ui.run("nav="+pg+";draw()")
  const form=ui.html().match(/<form class="composer[^>]*>[\s\S]*?<\/form>/)[0]
  assert.match(form,/<textarea id="q" rows="2"/)
  assert.match(form,/待编辑问题/)
  assert.match(form,/composer-toolbar/)
  assert.match(form,/aria-label="查询方式与模型设置"/)
  assert.match(form,/aria-label="发送"/)
  assert.doesNotMatch(form,/<select/)
 }
 ui.run("openComposerPrefs()")
 assert.equal(ui.dialog.open,true)
 assert.match(ui.dialog.innerHTML,/对话模型/)
 assert.match(ui.dialog.innerHTML,/测试模型 A/)
 ui.run("prefsMode='box';renderComposerPrefs();closeComposerPrefs()")
 assert.equal(ui.run('chosen'),'ai')
 assert.equal(ui.run('quick'),'待编辑问题')
 ui.run("openComposerPrefs();prefsMode='box';applyComposerPrefs()")
 assert.equal(ui.run('chosen'),'box')
 assert.match(ui.html(),/输入箱号…/)
 assert.equal(ui.run('quick'),'待编辑问题')
})
test('model settings preserve visible conversation and draft while omitting history from switched model',async()=>{
 const calls=[],ui=make(async p=>{calls.push(p);return {answer:'已核实',results:[]}})
 ui.run("updateModels([{label:'跟随 DSH 当前会话'},{label:'测试模型 A'}]);nav=1;chats=[['我','原问题'],['AI','原答案']];quick='请检查运输异常';draw();openComposerPrefs();prefsModel=1;applyComposerPrefs()")
 assert.equal(ui.run('modelIndex'),1)
 assert.equal(ui.run('historyStart'),2)
 assert.equal(ui.run('quick'),'请检查运输异常')
 assert.match(ui.html(),/原答案/)
 // Inspect the concrete host dispatch without a real model request.
 ui.run("call=async (name,args)=>{globalThis.captured={name,args};return {answer:'已核实',results:[]}}")
 await ui.run('converse()')
 assert.equal(ui.run('captured.name'),'chat')
 assert.equal(ui.run('captured.args.history'),'')
 assert.equal(ui.run('captured.args.modelIndex'),1)
 assert.match(ui.html(),/原答案/)
 assert.match(ui.html(),/已核实/)
})
test('composer respects IME composition and Shift+Enter; plain Enter sends, busy state cannot resubmit',()=>{
 const ui=make(async()=>result([]))
 ui.run("globalThis.sent=0;globalThis.prevented=0;ask=()=>sent++")
 for(const mods of ["shiftKey:true","isComposing:true","keyCode:229","ctrlKey:true","altKey:true","metaKey:true"]){
  ui.run("composerKey({key:'Enter',"+mods+",preventDefault(){prevented++}})")
 }
 assert.equal(ui.run('sent'),0)
 assert.equal(ui.run('prevented'),0)
 ui.run("composerKey({key:'Enter',preventDefault(){prevented++}})")
 assert.equal(ui.run('sent'),1)
 ui.run("busy=true;composerKey({key:'Enter',preventDefault(){prevented++}})")
 assert.equal(ui.run('sent'),1)
})
test('manual lookup supersedes an in-flight model result without replacing the new workspace',async()=>{
 let resolveChat
 const chatPromise=new Promise(r=>resolveChat=r)
 const ui=make(async p=>p.name==='tms_chat'?chatPromise:result(p.name==='tms_4pl'?[row]:[]))
 ui.run("nav=1;quick='请分析整体运输进度';draw()")
 const pending=ui.run('converse()')
 await ui.run("type='4pl';args['4pl'].number='QA-ORDER-10001';lookup()")
 resolveChat({structuredContent:{answer:'已取得结果',results:[{name:'tms_sky',args:{number:bill},data:{rows:[track],total:1,pages:1,page:0}}]}})
 await pending
 assert.equal(ui.run('type'),'4pl')
 assert.match(ui.html(),/QA-ORDER-10001/)
 assert.doesNotMatch(ui.html(),new RegExp(bill))
})
test('failure or absent results cannot be rendered as a definitive no-records answer',async()=>{
 for(const [results,label] of [
  [[{name:'tms_sky',error:'服务端连接失败或超时',args:{number:bill}}],/暂不能判断是否存在匹配记录/],
  [[],/本次没有执行实时业务查询/]
 ]){
  const ui=make(async()=>({structuredContent:{answer:'未找到业务数据',results}}))
  await ui.run("quick='请检查这批运输业务';converse()")
  assert.match(ui.html(),label)
  assert.doesNotMatch(ui.html(),/未找到业务数据/)
 }
 const ui=make(async()=>({structuredContent:{data:'malformed'}}))
 await ui.run("nav=1;query('sky')")
 assert.match(ui.html(),/业务接口返回格式无效/)
 assert.doesNotMatch(ui.html(),/暂无匹配记录/)
})
test('authorization reset erases previous tenant context even after a related-query return and pending follow-up',async()=>{
 let resolveTask
 const taskPromise=new Promise(r=>resolveTask=r)
 const ui=make(async p=>p.name==='tms_follow'?taskPromise:result([]))
 ui.run("data.sky="+JSON.stringify({rows:[track]})+";openRow('sky',0,2);selectedOption=0;editingFollow=true;draft.when='2027-01-01T10:00';draft.who='QA';draft.what='核实';favorites.add('sky:'+active.r.masterBillNo);chats=[['AI','此前授权数据']];quick='此前授权草稿';backContext=snapshotContext()")
 const pending=ui.run('saveTask()')
 ui.run('resetAuthorizedContext();returnContext()')
 assert.equal(ui.run('backContext'),null)
 assert.equal(ui.run('recentKeys.length'),0)
 assert.equal(ui.run('favorites.size'),0)
 assert.equal(ui.run('quick'),'')
 assert.equal(ui.run('chats.length'),0)
 assert.equal(ui.run('active'),null)
 assert.equal(ui.run('tasks.length'),0)
 resolveTask(result([{id:'TEST-TASK',ref:bill,who:'QA',what:'核实',due:'2027-01-01T10:00',done:0}]))
 await pending
 assert.equal(ui.run('tasks.length'),0)
 assert.equal(ui.run('nav'),0)
 assert.doesNotMatch(ui.html(),/此前授权数据|QATEST987654321/)
})
test('MCP initialization reports the same version as the installed package',async()=>{
 const {rpc}=await import('./core.mjs')
 const {result}=await rpc({id:1,method:'initialize',params:{}},{},'QA')
 const pkg=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'))
 assert.equal(result.serverInfo.version,pkg.version)
})

test('V9 air and import entries never reuse ocean data or call a model; return and explicit ocean query work',async()=>{
 const calls=[],ui=make(async p=>{calls.push(p);return result([track])})
 assert.doesNotMatch(ui.html(),/data-a="air"|data-a="import"/)
 await ui.run("quick='空运分批 QA-ORDER-10001 到齐了吗';converse()")
 assert.equal(calls.length,0);assert.match(ui.html(),/暂不能查询真实空运分批数据/);assert.doesNotMatch(ui.html(),/暂无匹配记录/)
 await ui.run("quick='这票到齐了吗';converse()")
 assert.equal(calls.length,0)
 await ui.run("quick='查询进口放行 QATEST987654321';converse()")
 assert.equal(calls.length,0);assert.match(ui.html(),/暂不能查询真实进口放行数据/)
 await ui.run("quick='123-12345678';converse()")
 assert.equal(calls.length,0);assert.match(ui.html(),/暂不能查询真实空运分批数据/)
 ui.run("move(0)");assert.match(ui.html(),/今天有哪些运输任务/)
 await ui.run("switchTo('sky')")
 await ui.run("quick='"+bill+"';converse()")
 assert.match(ui.html(),/履约证据链/);assert.ok(calls.every(p=>p.name==='tms_sky'))
})
test('manual ocean form rejects an explicit AWB without network request',async()=>{
 let calls=0;const ui=make(async()=>{calls++;return result([])})
 ui.run("type='sky';args.sky.number='123-12345678';lookup()")
 assert.equal(calls,0);assert.match(ui.html(),/接口待接通/)
})
test('all 14 loaded rows accessible without a new network request',async()=>{
 const ui=make(async p=>result(Array.from({length:p.name==='tms_sky'?4:p.name==='tms_4pl'?10:0},(_,i)=>({shipmentNo:p.name+i}))))
 await ui.run('refresh()')
 assert.equal((ui.html().match(/class="job"/g)||[]).length,14)
 assert.equal(ui.run("data.sky.rows=Array(13).fill({});list('sky').split('class=\"entry\"').length-1"),13)
})
test('partial failure and stale follow-up data are not presented as current',async()=>{
 let offline=false
 const ui=make(async p=>{if(offline&&p.name!=='tms_4pl')throw Error('服务超时');return result(p.name==='tms_tasks'?[{ref:'STALE-REF'}]:[row])})
 await ui.run('refresh()');offline=true;await ui.run('refresh()')
 assert.ok(ui.html().includes('在途追踪加载失败'))
 assert.ok(!ui.html().includes('STALE-REF'))
 assert.ok(ui.html().includes('跟进记录加载失败'))
 ui.run('move(3)');assert.ok(!ui.html().includes('暂无跟进记录'))
})
test('explicit air and customs paraphrases never use maritime tools',async()=>{
 const {unsupportedScene}=await import('./capabilities.mjs')
 const ui=make(()=>{throw Error('unexpected')})
 for(const [q,s] of [['进口货物是否已经放行','import'],['查一下这票的清关情况','import'],['MAWB12345678','air'],['进口海运运单','']]){
 assert.equal(unsupportedScene(q),s);assert.equal(ui.run('unsupportedScene('+JSON.stringify(q)+')'),s)}
})
test('new unfiltered tool result clears the preceding bill and identifier type',()=>{
 const ui=make(()=>{})
 ui.run("args.sky={number:'PREVIOUS',kind:'CONTAINER'};syncResults([{name:'tms_sky',args:{page:0},data:{rows:[]}}],viewEpoch,chatEpoch)")
 assert.equal(ui.run('args.sky.number'),'');assert.equal(ui.run('args.sky.kind'),'MASTER_BILL')
})
test('separates negative, resolved, conflicting and historical event evidence',()=>{
 const ui=make(()=>{})
 for(const [node,boxes,expected] of [['离港延误',[],'当前异常'],['延误已解除',[],'已恢复'],['未发生延误',[],'未见异常'],['',[],'证据不足'],['离港延误',['已还空','运输中'],'证据冲突'],['离港延误',['已还空'],'历史预警'],['离港延误',['未还空'],'当前异常'],['延误未解除',[],'当前异常'],['延误已解除',['运输异常'],'证据冲突']]){
  const r={milestoneName:node,boxes:boxes.map(milestoneName=>({milestoneName}))}
  assert.equal(ui.run('assessment('+JSON.stringify(r)+').label'),expected)
 }
})
test('cross-check rejects ambiguous, foreign, mismatched or incomplete candidate evidence',()=>{
 const ui=make(()=>{})
 const order={...row,boxes:track.boxes,tenantId:'A'},peer={...track,tenantId:'A'}
 for(const [peers,label] of [[[peer],'核对一致'],[[track],'租户待核实'],[[{...peer,tenantId:'B'}],'租户不一致'],[[peer,peer],'多条候选'],[[{...peer,polFiveCode:'OTHER'}],'字段冲突'],[[{...peer,boxes:[]}],'字段不完整'],[[{...peer,masterBillNo:'ZZZ'}],'未匹配']]){
  assert.equal(ui.run('reconcile('+JSON.stringify(order)+','+JSON.stringify(peers)+').label'),label)
 }
})
test('selected bill answers stay scoped, no stale model replies on a switch',async()=>{
 let resolve;const ui=make(()=>new Promise(r=>resolve=r))
 ui.run("data.sky="+JSON.stringify({rows:[track,{...track,masterBillNo:'OTHER-002'}]})+";openRow('sky',0);quick='这票还延误吗？'")
 assert.ok(ui.html().includes('当前单据'))
 await ui.run('converse()')
 assert.match(ui.run("chats.at(-1)[1]"),/历史预警/)
 const pending=ui.run("quick='分析这票的费用';converse()")
 ui.run("openRow('sky',1)")
 resolve({structuredContent:{answer:'WRONG-OBJECT',results:[]}});await pending
 assert.ok(!ui.html().includes('WRONG-OBJECT'))
 assert.equal(ui.run('active.r.masterBillNo'),'OTHER-002')
})
test('cross-check is read only and cannot land on the next shipment',async()=>{
 let resolve,calls=[]
 const ui=make(p=>{calls.push(p);return new Promise(r=>resolve=r)})
 ui.run("data['4pl']="+JSON.stringify({rows:[row,{shipmentNo:'QA-OTHER'}]})+";openRow('4pl',0)")
 assert.equal(calls.length,1);assert.equal(calls[0].arguments.number,bill)
 ui.run("openRow('4pl',1)");resolve(result([track]));await new Promise(r=>setImmediate(r))
 assert.equal(ui.run('active.r.shipmentNo'),'QA-OTHER')
 assert.ok(!ui.html().includes('租户待核实'))
 assert.equal(ui.run('data.sky'),undefined)
})
test('same number with multiple rows cannot replace a selected record',async()=>{
 const ui=make(async()=>({structuredContent:{answer:'UNSAFE-MERGE',results:[{name:'tms_sky',args:{number:bill},data:{rows:[track,track]}}]}}))
 ui.run("data.sky="+JSON.stringify({rows:[track]})+";openRow('sky',0);quick='这票还需要多少费用'")
 await ui.run('converse()')
 assert.doesNotMatch(ui.run("chats.at(-1)[1]"),/UNSAFE-MERGE/)
})
test('back to list discards late model output and restores the filter',async()=>{
 let resolve
 const ui=make(()=>new Promise(r=>resolve=r))
 ui.run("args.sky.number='"+bill+"';data.sky="+JSON.stringify({rows:[track]})+";openRow('sky',0)")
 const pending=ui.run("quick='这票预计何时到港';converse()")
 ui.run("leaveDetail()");resolve({structuredContent:{answer:'OLD-REPLY',results:[]}});await pending
 assert.equal(ui.run('active'),null);assert.equal(ui.run('args.sky.number'),bill)
 assert.equal(ui.run('chats.length'),1)
})
test('mixed pagination warns on repeats and reconciles complete mode pages without dropping sailings',async()=>{
 const ui=make(async ({arguments:a})=>{
  const r={...sailing,voyage:'A'}
  if(a.mode==='all')return result([r],3,2,a.page)
  if(a.mode==='direct')return result([{...r,voyage:a.page?'B':'A'}],2,2,a.page)
  return result([{...r,voyage:'C',isTransit:1}])
 })
 ui.run("type='schedule';nav=1;Object.assign(args.schedule,{pol:'CNSHA',pod:'USLAX'})")
 await ui.run("query('schedule')");await ui.run("manualQuery('schedule',1)")
 assert.match(ui.html(),/跨页重复/)
 await ui.run('verifySailings()')
 assert.equal(ui.run("data.schedule.rows.map(r=>r.voyage).sort().join('')"),'ABC')
 assert.match(ui.html(),/直达 2 · 中转 1/)
 ui.run('restoreSailings()')
 assert.equal(ui.run("data.schedule.page"),1)
})
test('a failed or ambiguous mode sweep cannot replace original results',async()=>{
 for(const fail of [true,false]){
 const ui=make(async ({arguments:a})=>{
  if(a.mode==='all')return result([sailing],2,2,0)
  if(fail)throw Error('timeout')
  return result([sailing,sailing],2,1,0)
 })
 ui.run("type='schedule';nav=1;Object.assign(args.schedule,{pol:'CNSHA',pod:'USLAX'})")
 await ui.run("query('schedule')");await ui.run('verifySailings()')
 assert.equal(ui.run("data.schedule.rows.length"),1)
 assert.match(ui.html(),/保留原结果/)
 }
})
test('business progress takes precedence over diagnostic text in every view',async()=>{
 const ui=make(async()=>result([]))
 for(const [r,expect] of [[track,'已还空'],[{boxes:[{milestoneName:'还空箱'}]},'已还空'],[row,'节点名称未返回'],[{},'暂无轨迹'],[{milestoneName:'提柜(货)'},'提柜(货)'],[{boxes:[{milestoneName:'已离港',time:200},{milestoneName:'已装船',time:100}]},'最新箱动态 · 已离港'],[{boxes:[{milestoneName:'已装船'},{milestoneName:'已离港'}]},'各箱进度不同'],[{boxes:[{milestoneName:'还空箱'},{}]},'1/2 箱已还空']]){
  ui.run("data.sky={rows:["+JSON.stringify(r)+"]};active=null;move(0)")
  assert.ok(ui.html().includes(expect),expect)
  assert.ok(!/证据不足|节点待核实|待核实|未见异常|历史预警/.test(ui.html()))
  ui.run("type='sky';move(1)")
  assert.ok(ui.html().includes(expect))
  ui.run("openRow('sky',0)")
  assert.ok(ui.html().includes(expect))
  assert.ok(ui.run('deterministicSummary(active.r)').includes(expect))
 }
})
test('negative and planned returns never close active warnings',()=>{
 const ui=make(()=>{})
 for(const m of ['尚未还空','预计还空箱','待还空','还空超时','未完成还空','取消还空','已预约还空']){
  assert.equal(ui.run('returned('+JSON.stringify({milestoneName:m})+')'),false,m)
 }
})
test('model and panel share business status and suppress diagnostic codes',async()=>{
 const {modelFacts}=await import('./progress.mjs')
 const logic=html.slice(html.indexOf('const ship=r=>'),html.indexOf('function nodeNote(r)'))
 assert.ok(readFileSync(new URL('./progress.mjs',import.meta.url),'utf8').includes(logic))
 const projected=modelFacts({rows:[track,{...row,currentMilestoneCode:'QA_NODE',traceUpdateTime:1767000000000}, {milestoneName:'离港延误',boxes:[{milestoneName:'未还空'}]}]})
 assert.equal(projected.rows[0].progress,'已还空');assert.equal(projected.rows[0].currentWarning,false)
 assert.match(projected.rows[1].progress,/轨迹更新/);assert.doesNotMatch(JSON.stringify(projected),/QA_NODE|证据不足|节点待核实/)
 assert.equal(projected.rows[2].currentWarning,true)
})
