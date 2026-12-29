import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

// This suite uses a synthetic DSH bridge. It tests actual browser rendering,
// not the native DSH host, real model credentials, or production business APIs.
const html=readFileSync(new URL('../ui.html',import.meta.url),'utf8')
const fixture={
 track:{masterBillNo:'QATEST987654321',polFiveCode:'CNSHA',podFiveCode:'AUMEL',milestoneName:'起运港离港延误',boxes:[{containerNo:'QATX1234567',milestoneName:'还空箱'},{containerNo:'QATX1234568',milestoneName:'还空箱'}]},
 row:{shipmentNo:'QA-ORDER-10001',masterBill:'QATEST987654321',originStandardCode:'CNSHA',destinationStandardCode:'AUMEL',currentMilestoneCode:'RCVE'},
 schedule:{vessel:'QA VESSEL',voyage:'V001',polCode:'CNSHA',podCode:'AUMEL',etd:'2027-01-01',eta:'2027-01-20',isTransit:0},
}
async function newPanel(browser,width,height){
 const page=await browser.newPage({viewport:{width,height}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.setContent(html)
 await page.evaluate(f=>{
  let tasks=[],records=[]
  window.qaRecords=records
  const result=rows=>({structuredContent:{rows,total:rows.length,pages:1,page:0,queriedAt:new Date().toISOString()}})
  const init=async p=>{
   records.push({name:p.name,args:p.arguments})
   if(p.name==='host_booking_review'){
    const create=p.arguments.action==='create'
    return {structuredContent:{enabled:true,ticket:'qa-ticket',action:p.arguments.action,review:{shipperName:'QA',orderNumber:create?undefined:'BK-QA',similar:[],checked:0,total:0,emailToForwarder:'qa@example.invalid'}}}
   }
   if(p.name==='host_booking_commit'){
    const create=p.arguments.action==='create'
    return {structuredContent:{verified:true,id:'42',number:'BK-QA',action:p.arguments.action,status:create?'DRAFT':'BOOKING',message:create?'已创建草稿，尚未提交':'提交请求已成功，等待回执'}}
   }
   if(p.name==='tms_booking'&&p.arguments.operation==='searchForwarderCompanies')return result([{id:'43',companyName:'QA agent',email:'qa@example.invalid',collaborationMode:'EMAIL_COLLABORATION'}])
   if(p.name==='host_verify')return {structuredContent:{version:'QA',platform:'synthetic',scope:'合成测试诊断',checks:[{name:'空运分批',status:'blocked',reason:'真实接口契约未核实'},{name:'DSH 当前模型',status:'pass',reason:'合成回执'}]}}
   if(p.name==='host_auth_status')return {structuredContent:{configured:{JUSLINK_KEY:true},remember:true,rememberAvailable:true}}
   if(p.name==='tms_sky')return result(!p.arguments.number||[f.track.masterBillNo,...f.track.boxes.map(b=>b.containerNo)].includes(p.arguments.number)?[f.track]:[])
   if(p.name==='tms_4pl')return result(!p.arguments.number||p.arguments.number===f.row.shipmentNo?[f.row]:[])
   if(p.name==='tms_schedule')return result([f.schedule])
   if(p.name==='tms_follow'){
    tasks=[{id:'QA-LOCAL-TASK',ref:p.arguments.ref,who:p.arguments.who,what:p.arguments.what,due:p.arguments.when,done:0,events:[{kind:'created',at:new Date().toISOString()}]}]
    return result(tasks)
   }
   if(p.name==='tms_check'){
    tasks=tasks.map(t=>({...t,done:Number(p.arguments.done),events:[{kind:p.arguments.done?'completed':'reopened',at:new Date().toISOString()},...t.events]}))
    return result(tasks)
   }
   if(p.name==='tms_chat')return {structuredContent:{answer:'已收到 QA 问题',results:[]}}
   return result(tasks)
  }
  window.initTms(init,[{label:'跟随 DSH 当前会话'},{label:'测试模型 / long-model-name-12345678901234567890'}])
 },fixture)
 await page.waitForFunction(()=>document.querySelectorAll('.ledger .job').length>=2)
 return {page,errors}
}
const launch=()=>chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})})
async function inspectLayout(page,expectComposer){
 return page.evaluate(expectComposer=>{
  let issues=[];const el=s=>document.querySelector(s),rect=s=>el(s)?.getBoundingClientRect()
  const check=(b,m)=>{if(!b)issues.push(m)}
  check(document.documentElement.scrollWidth<=innerWidth+1,'document horizontally overflows')
  const header=rect('.top6'),nav=rect('.top6 nav'),tools=rect('.top6 .tools'),brand=rect('.top6 .wordmark')
  check(tools.right<=innerWidth+1&&brand.left>=-1,'toolbar clips')
  check(nav.left>=-1&&nav.right<=innerWidth+1&&nav.bottom<=header.bottom+1,'primary nav clips')
  if(expectComposer){
   const f=rect('.compact-composer'),chat=rect('.task-chat'),send=rect('.composer-toolbar .send'),settings=rect('.composer-settings'),q=rect('#q')
   check(!!(f&&send&&settings&&q),'composer missing')
   if(f&&send&&settings&&q){
    check(send.right<=f.right+1&&q.right<=f.right+1&&send.left>=settings.right-1&&send.bottom<=f.bottom+1,'composer controls overlap')
    check(send.width>=39&&send.height>=39&&getComputedStyle(el('.composer-toolbar .send')).color==='rgb(255, 255, 255)','send button size/contrast')
    if(chat)check(f.bottom<=chat.bottom+1&&f.top>=chat.top-1&&f.left>=chat.left-1&&f.right<=chat.right+1,'composer clipped by chat panel')
   }
  }
  const work=el('.v9work')
  if(work)check(work.scrollWidth<=work.clientWidth+1,'workspace horizontally overflows')
  return issues
 },expectComposer)
}
test('actual Chromium: V9 four workspaces in desktop, narrow and short host sizes / both themes',async()=>{
 const browser=await launch(),issues=[]
 try{
  for(const [w,h] of [[1440,900],[1024,768],[1024,520],[760,700],[520,650],[360,600]]){
   const {page,errors}=await newPanel(browser,w,h)
   for(const dark of [false,true]){
    if(dark)await page.locator('[aria-label="明暗"]').click()
    for(const state of ['home','tracking','detail','decision','follow','schedule','air','import']){
     // Navigate using the exposed workflow state transitions; click-driven main flow tested separately.
     await page.evaluate(state=>{
      if(state==='home')move(0)
      if(state==='tracking'){active=null;switchTo('sky');move(1)}
      if(state==='detail')openRow('sky',0,1)
      if(state==='decision'){openRow('sky',0,2);selectedOption=0;editingFollow=true;draw()}
      if(state==='follow')move(3)
      if(state==='schedule')switchTo('schedule')
      if(state==='air'||state==='import')openBlocked(state)
     },state)
     const errors=await inspectLayout(page,state!=='follow')
     for(const detail of errors)issues.push({width:w,height:h,theme:dark?'dark':'light',state,detail})
    }
   }
   for(const error of errors)issues.push({width:w,height:h,error})
   await page.close()
  }
  assert.deepEqual(issues,[])
 }finally{await browser.close()}
})
test('actual Chromium: compact composer, mode/model settings, detail, decision, follow-up and return',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1024,768)
  const button=(n,exact=true)=>page.getByRole('button',{name:n,exact})
  await page.locator('#q').fill('QA draft')
  await button('查询方式与模型设置').click()
  await page.locator('dialog select[aria-label="对话模型"]').selectOption('1')
  await button('取消').click()
  assert.equal(await page.locator('#q').inputValue(),'QA draft')
  await button('查询方式与模型设置').click()
  await page.locator('dialog select[aria-label="对话模型"]').selectOption('1')
  await button('确定').click()
  assert.equal(await page.evaluate(()=>modelIndex),1)
  assert.equal(await page.locator('#q').inputValue(),'QA draft')
  await page.locator('#q').fill(fixture.track.masterBillNo)
  await button('发送').click()
  await page.waitForFunction(()=>document.querySelector('.detail6')?.innerText.includes('履约证据链'))
  assert.match(await page.locator('.detail6').innerText(),/历史预警 · 起运港离港延误/)
  await button('查询同航线船期').click()
  await page.waitForFunction(()=>document.querySelector('.v9work')?.innerText.includes('QA VESSEL'))
  await button('返回原业务').click()
  assert.match(await page.locator('.detail6').innerText(),/履约证据链/)
  await button('诊断与比选').click()
  await page.locator('.option-row').first().click()
  await button('加入持续跟进').click()
  await button('取消').click()
  await button('加入持续跟进').click()
  await page.locator('input[type="datetime-local"]').fill('2027-01-01T10:00')
  await button('确认跟进').click()
  await page.waitForFunction(()=>document.querySelector('.follow-record'))
  await button('完成本次检查').click()
  await page.waitForFunction(()=>document.querySelector('.follow-record')?.innerText.includes('重新打开'))
  await button('重新打开').first().click()
  await page.waitForFunction(()=>document.querySelector('.follow-record')?.innerText.includes('待检查'))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('actual Chromium: missing business contracts are explicit; automatic diagnostic UI',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1024,768)
  assert.equal(await page.getByRole('button',{name:'空运分批',exact:true}).count(),0)
  await page.locator('#q').fill('查询空运分批')
  await page.getByRole('button',{name:'发送',exact:true}).click()
  await page.getByText('暂不能查询真实空运分批数据').waitFor()
  const before=await page.evaluate(()=>qaRecords.length)
  await page.locator('#q').fill('123-12345678')
  await page.getByRole('button',{name:'发送',exact:true}).click()
  assert.equal(await page.evaluate(()=>qaRecords.length),before)
  await page.getByRole('button',{name:'返回工作台',exact:true}).click()
  assert.equal(await page.getByRole('button',{name:'进口放行',exact:true}).count(),0)
  await page.locator('#q').fill('查询进口放行')
  await page.getByRole('button',{name:'发送',exact:true}).click()
  await page.getByText('暂不能查询真实进口放行数据').waitFor()
  await page.getByRole('button',{name:'授权管理',exact:true}).click()
  await page.getByRole('button',{name:'运行自动诊断',exact:true}).click()
  await page.getByText('真实接口契约未核实').waitFor()
  assert.equal(await page.evaluate(()=>qaRecords.filter(x=>x.name==='host_verify').length),1)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('last loaded job remains reachable and retry only repeats failed requests',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1024,720)
  await page.evaluate(async()=>{
   const original=window.hostCall
   window.hostCall=async p=>{
    if(p.name!=='tms_4pl')return original(p)
    return {structuredContent:{rows:Array.from({length:13},(_,i)=>({shipmentNo:'QA-SHIP-'+i})),total:13,page:0,pages:1,queriedAt:new Date().toISOString()}}
   }
   await refresh()
  })
  const last=page.locator('.ledger .job').filter({hasText:'QA-SHIP-12'})
  await last.getByRole('button',{name:'查看详情'}).click()
  await page.locator('.workspace-title h2').filter({hasText:'QA-SHIP-12'}).waitFor()
  await page.evaluate(async()=>{
   move(0)
   const original=window.hostCall
   window.retried=[]
   let failed=false
   window.hostCall=async p=>{
    window.retried.push(p.name)
    if(p.name==='tms_sky'&&!failed){failed=true;throw Error('查询超时')}
    return original(p)
   }
   await refresh();window.retried=[]
  })
  await page.getByRole('button',{name:'重试失败项'}).click()
  await page.locator('.refresh-warning').waitFor({state:'detached'})
  assert.deepEqual(await page.evaluate(()=>window.retried),['tms_sky'])
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('scoped question, cross-source evidence, escalation and back navigation stay on one record',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1024,720)
  await page.locator('.ledger .job').filter({hasText:'QA-ORDER-10001'}).getByRole('button',{name:'查看详情'}).click()
  await page.locator('.crosscheck').filter({hasText:'租户待核实'}).waitFor()
  assert.match(await page.locator('.check-items').innerText(),/主提单 一致/)
  const count=await page.evaluate(()=>qaRecords.length)
  await page.locator('#q').fill('这票有异常吗？')
  await page.getByRole('button',{name:'发送',exact:true}).click()
  await page.locator('.talk .conversation').last().filter({hasText:'节点名称未返回'}).waitFor()
  assert.equal(await page.evaluate(()=>qaRecords.length),count)
  await page.getByRole('button',{name:'诊断与比选'}).click()
  assert.match(await page.locator('.context-note').innerText(),/QA-ORDER-10001/)
  await page.getByRole('button',{name:'返回业务列表'}).click()
  assert.equal(await page.locator('.context-note').count(),0)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('mixed-page duplicate warning supports verification and return to the original page',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1024,720)
  await page.evaluate(async sailing=>{
   const original=window.hostCall
   window.hostCall=async p=>{
    if(p.name!=='tms_schedule')return original(p)
    const {mode,page}=p.arguments, all=mode==='all', via=mode==='transit'
    return {structuredContent:{page,mode,total:all?2:1,pages:all?2:1,rows:[{...sailing,isTransit:via?1:0,voyage:via?'QA-VIA':'QA-ONE'}],queriedAt:new Date().toISOString()}}
   }
   type='schedule';nav=1;Object.assign(args.schedule,{pol:'CNSHA',pod:'AUMEL'})
   await manualQuery('schedule')
  },fixture.schedule)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await click('下一页')
  await page.getByText(/发现跨页重复/).waitFor()
  await click('分类复核')
  await page.getByText(/直达 1 · 中转 1/).waitFor()
  assert.equal(await page.locator('.v9work .entry').count(),2)
  await click('返回原结果')
  await page.getByText('2 / 2',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('workbench and detail separate the active node from historical alerts',async()=>{
 const browser=await launch()
 try{
  for(const width of [390,1024]){
   const {page,errors}=await newPanel(browser,width,720)
   const ledger=page.locator('.ledger')
   assert.doesNotMatch(await ledger.innerText(),/历史预警|节点待核实|待核实|证据不足/)
   const job=ledger.locator('.job').filter({hasText:fixture.track.masterBillNo})
   assert.match(await job.innerText(),/已还空/)
   await job.getByRole('button',{name:'查看详情'}).click()
   assert.match(await page.locator('.detail6').innerText(),/历史预警/)
   assert.match(await page.locator('.detail6 .status').first().innerText(),/已还空/)
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})

test('booking conversation, no unsolicited tracking, two distinct approvals at desktop and narrow widths',async()=>{
 const browser=await launch()
 try{
  for(const [width,height] of [[1440,900],[360,640]]){
   const {page,errors}=await newPanel(browser,width,height)
   const button=name=>page.getByRole('button',{name,exact:true})
   const check=async()=>{
    assert.equal(await page.locator('nav .chosen').innerText(),'智能工作台')
    assert.equal(await page.locator('.context-note,.detail6').count(),0)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
   }
   const commits=()=>page.evaluate(()=>qaRecords.filter(x=>x.name==='host_booking_commit').length)
   if(width===360)await page.locator('[aria-label="明暗"]').click()
   await page.evaluate(()=>openRow('4pl',0))
   await button('智能工作台').click()
   await page.locator('#q').fill('你好')
   await page.locator('#q').press('Enter')
   await page.getByText('已收到 QA 问题').waitFor({timeout:5000})
   await check()
   const before=await page.evaluate(()=>qaRecords.length)
   await page.locator('#q').fill('可以创建订舱吗')
   await button('发送').click()
   await page.getByRole('heading',{name:'海运出口需求'}).waitFor({timeout:5000})
   await check()
   assert.equal(await page.evaluate(()=>qaRecords.length),before)
   assert.doesNotMatch(await page.locator('body').innerText(),/QA-ORDER-10001/)
   const fields=page.locator('.booking-v9 form').first().locator('input')
   for(const [i,v] of ['QA','CNSHA','AUMEL','2027-01-01','QA cargo','2×40HQ'].entries())await fields.nth(i).fill(v)
   await button('查找货代').click()
   await button('选用').click()
   await button('核对并创建草稿').click()
   await button('取消').click()
   assert.equal(await commits(),0)
   await button('核对并创建草稿').click()
   await check()
   await button('确认创建草稿').click()
   await button('核对提交信息').click()
   assert.equal(await commits(),1)
   await button('确认提交并允许通知货代').click()
   await page.getByText('提交请求已成功，等待回执').waitFor({timeout:5000})
   assert.equal(await commits(),2)
   await check()
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})
test('read-only booking across turns on narrow DSH panel',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,390,740)
  await page.evaluate(()=>authState.bookingWrite=false)
  await page.locator('#q').fill('我要订舱，上海到洛杉矶')
  await page.locator('#q').press('Enter')
  await page.getByText('当前只读',{exact:true}).waitFor({timeout:5000})
  await page.getByLabel('补充订舱信息').fill('货主：示例公司，货物：家具，2027-02-10 出货，2×40HQ')
  await page.getByRole('button',{name:'填入需求'}).click()
  assert.match(await page.locator('#missing17').innerText(),/六项信息已填写/)
  assert.doesNotMatch(await page.locator('body').innerText(),/核对并创建草稿/)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('V9 booking workspace: import, multi-box, collapse, distinct dates and cancel',async()=>{
 const browser=await launch()
 try{
  for(const [width,height] of [[1440,820],[390,710]]){
   const {page,errors}=await newPanel(browser,width,height)
   const button=name=>page.getByRole('button',{name,exact:true})
   await page.locator('#q').fill('可以创建订舱吗')
   await button('发送').click()
   await button('收起对话').click()
   assert.equal(await page.locator('.assist17').count(),0)
   await button('展开对话').click()
   const sample={company:'QA',pol:'Shanghai',pod:'Los Angeles',date:'2027-02-01',etd:'2027-02-11',cargo:'sample',boxes:'2×40HQ'}
   const input=page.locator('.booking-v9 input[type=file]')
   await input.setInputFiles({name:'qa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))})
   await button('确认填入').click({timeout:5000})
   assert.equal(await page.getByLabel('目的港').inputValue(),'USLAX')
   assert.equal(await page.getByLabel('目标 ETD').inputValue(),'2027-02-11')
   await button('配置多箱型').click()
   await button('增加箱型').click()
   await button('填入箱量').click()
   assert.equal(await page.getByLabel('箱型箱量',{exact:true}).inputValue(),'2×40HQ，1×20GP')
   for(let theme=0;theme<2;theme++){
    await page.locator('[aria-label="明暗"]').click()
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
    const style=await button('核对并创建草稿').evaluate(b=>{const s=getComputedStyle(b);return [s.backgroundColor,s.color,s.fontSize,s.fontWeight,b.offsetHeight>=39]})
    assert.deepEqual(style,['rgb(33, 79, 209)','rgb(255, 255, 255)','14px','600',true])
   }
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})

test('booking ambiguity and destructive actions require user choices; leaving review has no write',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1280,600)
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.locator('#q').fill('可以创建订舱吗')
  await button('发送').click()
  await page.getByLabel('起运港').fill('波特兰')
  await button('查询前后 7 天船期').click()
  await page.locator('dialog [data-port="USPDX"]').click({timeout:5000})
  assert.equal(await page.getByLabel('起运港').inputValue(),'USPDX')
  await page.evaluate(()=>{bk.tab='orders';bk.row={id:'42',orderNumber:'QA-42',status:'BOOKING'};draw()})
  await button('申请取消订舱').click()
  await page.getByLabel('请重新输入完整单号').fill('QA-42')
  await page.getByLabel('取消原因').fill('QA')
  await button('核对取消信息').click()
  await button('放弃操作').click({timeout:5000})
  assert.equal(await page.evaluate(()=>window.qaRecords.filter(x=>x.name==='host_booking_commit').length),0)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('V9 result correction shows only missing fields, ties preview to order and shipment, never posts on preview',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1120,640)
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.evaluate(()=>{
   bookingMode=true;bk.tab='orders';bk.row={id:'42',orderNumber:'QA-42',status:'BOOKING'}
   bk.extraOp='getBookingResult';bk.extra={title:'订舱结果',rows:[{shipmentId:'77',confirmedReceiptId:'2',vesselName:'EXISTING'}]};draw()
  })
  await button('补录订舱结果').click({timeout:5000})
  assert.equal(await page.locator('dialog input[name=vesselName]').count(),0)
  await page.locator('dialog input[name=soNumber]').fill('QA-SO')
  await button('核对本次补录').click()
  await button('放弃操作').click({timeout:5000})
  const writes=await page.evaluate(()=>window.qaRecords.filter(x=>['host_booking_review','host_booking_commit'].includes(x.name)))
  assert.equal(writes.length,1)
  assert.equal(writes[0].name,'host_booking_review')
  assert.equal(writes[0].args.shipmentId,'77')
  assert.equal(writes[0].args.id,'42')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('booking assistant fills its track across host widths, theme and collapse cycles',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1140,910)
  const click=name=>page.getByRole('button',{name,exact:true}).click({timeout:5000})
  await click('发起订舱')
  await page.getByLabel('补充订舱信息').fill('上海到洛杉矶')
  for(const [width,height] of [[1140,910],[1440,720],[1024,650],[781,650],[761,620],[760,620],[390,710]]){
   await page.setViewportSize({width,height})
   await click('收起对话')
   await click('展开对话')
   await page.locator('[aria-label="明暗"]').click()
   assert.equal(await page.getByLabel('补充订舱信息').inputValue(),'上海到洛杉矶')
   await page.locator('.assist17').evaluate(panel=>{
   const rect=node=>node.getBoundingClientRect()
   const title=panel.querySelector('h3'),box=rect(panel),grid=rect(panel.parentElement),work=rect(panel.nextElementSibling)
   const desktop=innerWidth>760
   if(box.width<grid.width*(desktop?0.24:0.98)||box.height<140||panel.scrollWidth>panel.clientWidth+1)throw Error('Assistant dimensions '+[innerWidth,box.width,box.height,grid.width])
   if(desktop&&Math.abs(work.left-box.right-16)>2)throw Error('Assistant column has an empty gutter')
   if(!desktop&&work.top<box.bottom-1)throw Error('Stacked form overlaps assistant')
   if(rect(title).height>parseFloat(getComputedStyle(title).lineHeight)+1)throw Error('Assistant heading wrapped')
   if(rect(panel.querySelector('textarea')).width<box.width-52)throw Error('Assistant composer collapsed')
  })
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('interactive totals, card routing, milestone drilldown and follow history',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1160,840)
  const click=async selector=>page.locator(selector).first().click({timeout:4500})
  await click('.metrics23 button:nth-child(4)')
  assert.equal(await page.locator('.ledger .job').count(),0)
  await click('.metrics23 button:first-child')
  await page.locator('.job').filter({hasText:'QA-ORDER-10001'}).locator('.tile').click({timeout:4000})
  await click('.nodes23 button')
  assert.match(await page.locator('dialog').innerText(),/履约节点/)
  await page.keyboard.press('Escape')
  await page.evaluate(()=>{tasks=[{ref:'QA',id:'1',what:'test',events:[{kind:'created'}]}];watches=[{number:'QA',issues:{},snapshot:{status:'INQUIRY'}}];move(3)})
  await click('.metrics23 button:nth-child(2)')
  await click('.follow-record p')
  assert.equal(await page.locator('.follow-record details[open]').count(),1)
  assert.equal(await page.locator('.watch19').count(),0)
  await click('.metrics23 button:nth-child(4)')
  assert.equal(await page.locator('.follow-record').count(),0)
  assert.equal(await page.locator('.watch19').count(),1)
  assert.doesNotMatch(await page.locator('.watch19').innerText(),/已核实放舱号|已匹配回执时间/)
  await click('.watch19 .nodes23 button')
  assert.match(await page.locator('dialog').innerText(),/订舱进度/)
  await page.keyboard.press('Escape')
  for(const width of [390,1024]){
   await page.setViewportSize({width,height:710})
   await click('[aria-label="明暗"]')
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('requirement entry reflects independent list availability and never substitutes orders',async()=>{
 const browser=await launch()
 try{
  const {page,errors}=await newPanel(browser,1120,800)
  for(const available of [false,true]){
   await page.evaluate(async available=>{
    const list={rows:[],total:0,page:0,pages:0}
    window.hostCall=async p=>p.name==='tms_booking_scope'?{structuredContent:{list,total:0}}:available?{structuredContent:list}:{isError:true}
    await enterBooking()
   },available)
   assert.equal(await page.getByRole('button',{name:'订舱需求',exact:true}).count(),Number(available))
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
