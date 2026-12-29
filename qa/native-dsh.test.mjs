// Actual published DSH RC.5 Web host in a disposable, credential-free CI environment.
// No production services are contacted, no real model or business claims are verified.
import {spawn} from 'node:child_process'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version
test('native DSH Git installation, authenticated host route, native tool registry and client panel', {timeout:180000},async()=>{
 assert.ok(process.env.CI&&process.env.DSH_HOME&&process.env.TMS_QA_PROFILE==='1','isolated CI only')
 const dir=mkdtempSync(join(tmpdir(),'jusgo-native-dsh-'))
 const env={...process.env,DSH_TELEMETRY_DISABLED:'1'}
 // Never expose business/model/runner credentials to the test DSH process.
 for(const k of Object.keys(env))if(/(?:TOKEN|SECRET|PASSWORD|API_KEY|JUSLINK_KEY|FOURPL_KEY|SKY_KEY|JUSGO_KEY|AI_KEY)/i.test(k))delete env[k]
 const child=spawn('dsh',['--profile','web','--no-open','--host','127.0.0.1','--port','0'],{cwd:dir,env,stdio:['ignore','pipe','pipe']})
 let stdout='',stderr='',browser
 child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');child.stdout.on('data',s=>stdout+=s);child.stderr.on('data',s=>stderr+=s)
 const safe=s=>String(s).replace(/https?:\/\/127\.0\.0\.1[^\s"'<>]*/g,'[local DSH URL]').replace(/(token|secret|password|api[_ -]?key)([=: ]+)[^\s,]+/gi,'$1$2[redacted]')
 try{
  const started=Date.now()
  let url
  while(Date.now()-started<90000){
   const match=/dsh web: (http:\/\/[^\s]+)/u.exec(stdout)
   if(match){url=match[1];break}
   if(child.exitCode!==null)throw Error('DSH exited before readiness: '+safe(stderr).slice(-3000))
   await new Promise(r=>setTimeout(r,500))
  }
  assert.ok(url,'DSH startup not confirmed: '+safe(stderr).slice(-3000))
  browser=await chromium.launch({headless:true})
  const page=await browser.newPage({viewport:{width:1200,height:820}})
  await page.goto(url,{waitUntil:'domcontentloaded'})
  const base=new URL(url).origin
  const res=await page.request.post(base+'/api/jusgo.v9',{headers:{'x-jusgo-v9':'1','origin':base},data:{name:'host_verify',arguments:{}}})
  assert.equal(res.status(),200,'plugin route did not load')
  const {structuredContent:report}=await res.json()
  assert.ok(report,'host diagnostic missing')
  assert.equal(report.version,version);assert.equal(report.platform,process.platform)
  assert.equal(report.overall,'blocked')
  assert.equal(report.checks.find(c=>c.name==='空运分批')?.status,'blocked')
  assert.equal(report.checks.find(c=>c.name==='进口放行')?.status,'blocked')
  assert.equal(report.checks.find(c=>c.name==='DSH Agent 自动诊断工具')?.status,'pass','native Agent tool not registered')
  console.log('DSH actual host loaded plugin '+version+'; native tool registration confirmed; no business or model credentials supplied.')
  // The official first-run notice is an inert modal; use the product's own
  // Continue and Configure later / Close actions on this disposable profile.
  const notice=page.getByRole('button',{name:/^(Continue|继续)$/})
  if(await notice.first().isVisible()||await notice.first().waitFor({state:'visible',timeout:12000}).then(()=>true,()=>false)){
   await notice.first().click()
   console.log('DSH first-run preview notice acknowledged in isolated profile.')
  }
  const later=page.getByRole('button',{name:/^(Configure later|稍后配置)$/})
  const close=page.getByRole('dialog').getByRole('button',{name:/^(Close|关闭)$/})
  const skip=later.or(close).first()
  if(await skip.waitFor({state:'visible',timeout:12000}).then(()=>true,()=>false)){
   await skip.click()
   console.log('DSH model configuration deferred; no API key entered.')
  }
  const panel=page.getByRole('button',{name:'国际海空 TMS V9',exact:true}).or(page.locator('[title="国际海空 TMS V9"]')).first()
  await panel.click({timeout:45000})
  const frame=page.frameLocator('iframe[title="JusGO V9"]')
  await frame.getByRole('heading',{name:'今天有哪些运输任务？'}).waitFor({timeout:20000})
  // The workbench must route this exact question even without a model or UAT key.
  await frame.locator('#q').fill('可以创建订舱吗')
  await frame.getByRole('button',{name:'发送',exact:true}).click()
  await frame.getByRole('heading',{name:'海运出口需求'}).waitFor({timeout:10000})
  await frame.locator('.assist17').evaluate(panel=>{
   const rect=node=>node.getBoundingClientRect()
   const title=panel.querySelector('h3'),box=rect(panel),grid=rect(panel.parentElement),work=rect(panel.nextElementSibling)
   const desktop=innerWidth>760
   if(box.width<grid.width*(desktop?0.24:0.98)||box.height<140||panel.scrollWidth>panel.clientWidth+1)throw Error('Assistant dimensions '+[innerWidth,box.width,box.height,grid.width])
   if(desktop&&Math.abs(work.left-box.right-16)>2)throw Error('Assistant column has an empty gutter')
   if(!desktop&&work.top<box.bottom-1)throw Error('Stacked form overlaps assistant')
   if(rect(title).height>parseFloat(getComputedStyle(title).lineHeight)+1)throw Error('Assistant heading wrapped')
   if(rect(panel.querySelector('textarea')).width<box.width-52)throw Error('Assistant composer collapsed')
  })
  assert.equal(await frame.locator('.detail6,.context-note').count(),0)
  assert.equal(await frame.locator('nav .chosen').innerText(),'智能工作台')
  await frame.getByRole('button',{name:'返回工作台',exact:true}).click()
  await frame.getByRole('button',{name:'订舱协同',exact:true}).click()
  await frame.locator('#key-JUSGO_KEY').waitFor({state:'visible'})
  assert.equal(await frame.locator('#key-JUSGO_KEY').getAttribute('type'),'password')
  await frame.getByRole('button',{name:'取消',exact:true}).click()
  assert.equal(await frame.getByRole('button',{name:'空运分批',exact:true}).count(),0)
  await frame.locator('#q').fill('查询空运分批')
  await frame.getByRole('button',{name:'发送',exact:true}).click()
  await frame.getByText('暂不能查询真实空运分批数据').waitFor()
  await frame.getByRole('button',{name:'返回工作台',exact:true}).click()
  assert.equal(await frame.getByRole('button',{name:'进口放行',exact:true}).count(),0)
  await frame.locator('#q').fill('查询进口放行')
  await frame.getByRole('button',{name:'发送',exact:true}).click()
  await frame.getByText('暂不能查询真实进口放行数据').waitFor()
  console.log('Actual DSH Web client loaded, both unavailable scene entry flows verified.')
  await frame.locator('.auth-trigger').click()
  await frame.getByRole('button',{name:'运行自动诊断',exact:true}).click()
  await frame.locator('.diagnostic-results').getByText('DSH Agent 自动诊断工具',{exact:true}).waitFor()
  await frame.locator('#diagnostic-report button').first().click()
  const runTool=async(name,args={})=>{
   const reply=await page.request.post(base+'/api/jusgo.v9',{headers:{'x-jusgo-v9':'1','origin':base},data:{name,arguments:args}})
   assert.equal(reply.status(),200)
   const body=await reply.json()
   assert.ok(Array.isArray(body.structuredContent?.rows),name+' missing rows')
   return body.structuredContent.rows
  }
  const ref='QA-ISOLATED-FOLLOW'
  assert.equal((await runTool('tms_tasks')).length,0)
  const [created]=await runTool('tms_follow',{ref,who:'QA',what:'QA isolated check',when:'2027-01-01T12:00'})
  assert.equal(created.ref,ref)
  await frame.locator('nav').getByRole('button',{name:'跟进中心',exact:true}).click()
  await frame.getByRole('button',{name:'刷新记录'}).click()
  const card=frame.locator('.follow-record').filter({hasText:ref})
  await card.getByRole('button',{name:'完成本次检查'}).click()
  await card.getByRole('button',{name:'重新打开'}).waitFor()
  assert.equal((await runTool('tms_tasks'))[0].done,1)
  await card.getByRole('button',{name:'重新打开'}).click()
  await card.getByRole('button',{name:'完成本次检查'}).waitFor()
  const [saved]=await runTool('tms_tasks')
  assert.equal(saved.done,0)
  assert.deepEqual(saved.events.map(e=>e.kind),['reopened','completed','created'])
  console.log('DSH visible diagnostics and isolated follow, complete, reopen and event readback passed.')
 }finally{
  await browser?.close();child.kill('SIGTERM');rmSync(dir,{recursive:true,force:true})
 }
})
