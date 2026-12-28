import {booking,operations,verifyScope,bookingToken} from './booking.mjs'
import {verify} from './verify.mjs'
import {unsupportedScene,unavailableAnswer} from './capabilities.mjs'
import {queryConnector} from './connector.mjs'
import {chat} from './chat.mjs'
import {readFileSync} from 'node:fs'
const VERSION=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version
const HTML=readFileSync(new URL('./ui.html',import.meta.url),'utf8')
const str={type:"string",maxLength:100},page={type:"integer",minimum:0,maximum:9999},schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const specs={
tms_orders:['JusGO 订舱单实时查询。number 订舱单号，留空查列表。',schema({number:str,page})],
tms_booking:['订舱协同查询及本地预览。input 为 JSON 字符串，含 path/query/body。listReceipts 用 path.bookingOrderId，getBookingResult 用 query.bookingOrderId，progress 用 path.id。写操作只返回预览，绝不发信或提交。',schema({operation:{type:'string',enum:Object.keys(operations)},input:{type:'string',maxLength:16000},page},['operation'])],
tms_booking_scope:['JusGO 订舱核对，可选历史订舱单号',schema({number:str})],
tms_chat:['仅用户明确要求转交已配置的独立模型时使用，普通 DSH 对话直接调用物流工具',{type:'object',properties:{question:{type:'string',maxLength:1200},history:{type:'string',maxLength:2400}},required:['question'],additionalProperties:false}],
tms_verify:['只读自动诊断：检查当前已授权业务接口，返回状态及数量，不返回单据明细、不修改业务或跟进记录',schema({})],
tms_open:['打开国际海空 TMS V9 实时工作台',schema({})],
tms_4pl:['4PL UAT 货主海运运单。number 为运单号，空查列表，page 从 0 开始',schema({number:str,page})],
tms_sky:['天眼 UAT 海运订阅，按主提单号、订舱号或箱号查。空查列表',schema({number:str,kind:{type:'string',enum:['MASTER_BILL','CONTAINER','BOOKING']},page})],
tms_schedule:['JusGO UAT 船期。五字港口代码，开船日期 YYYY-MM-DD，船司 SCAC 可选，四周内',schema({pol:str,pod:str,etd:str,carrier:str,mode:{type:'string',enum:['all','direct','transit']},page},['pol','pod','etd'])],
tms_tasks:['查询当前账户独立跟进中心记录',schema({})],
tms_follow:['用户确认后保存跟进计划，仅写入当前工作台。when 为北京时间 YYYY-MM-DDTHH:mm',schema({ref:str,who:str,what:{type:'string',maxLength:400},when:str},['ref','who','what','when'])],
tms_check:['按用户要求完成或重开本次检查，不修改物流状态',schema({id:str,done:{type:'boolean'}},['id','done'])]
}
const uri='ui://jusgo/tms-v1.html'
const tools=Object.entries(specs).map(([name,[description,inputSchema]])=>({name,description,inputSchema,annotations:{readOnlyHint:!['tms_follow','tms_check'].includes(name),destructiveHint:false},...(name==='tms_open'?{_meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri}}:{})}))
const fail=m=>{throw new Error(m)}
const fieldNames={pol:'起运港',pod:'目的港',etd:'开船日期',ref:'业务编号',who:'跟进角色',what:'核实事项',when:'检查时间',kind:'单号类型',number:'业务单号',mode:'运输方式',page:'页码'}
const validDate=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v

async function run(name,a,env,user){
 if(!Object.hasOwn(specs,name))fail('未知工具')
 const s=specs[name][1]
 for(const k of s.required)if(a[k]==null||String(a[k]).trim()==='')fail('请补充 '+(fieldNames[k]||'必要条件'))
 for(let [k,v] of Object.entries(a)){
 const t=s.properties[k];if(!Object.hasOwn(s.properties,k)||(t.type==='integer'?(!Number.isInteger(v)||v<0||v>9999):typeof v!==t.type)||v.length>t.maxLength||t.enum&&!t.enum.includes(v))fail('请核对 '+(fieldNames[k]||'查询条件'))
 if(typeof v==='string')a[k]=v.trim()
 }
 if(name==='tms_orders'||name==='tms_booking')return booking(a,env)
 if(name==='tms_booking_scope')return verifyScope(env,a.number)
 if(name==='tms_verify'){
 const result=await verify((n,b)=>run(n,b,env,user),{version:VERSION,signal:env.QA_SIGNAL})
  const resolved=bookingToken(env)
  const check=resolved?{name:'订舱协同 · JusGO（凭证 '+resolved.source+' · 指纹 '+resolved.fingerprint+'）',status:'blocked',reason:'请配置 JusGO 授权'}:{name:'订舱协同 · JusGO',status:'blocked',reason:'请配置 JusGO 授权'}
  if(resolved){
   try{
    const v=await verifyScope(env)
    Object.assign(check,{count:v.total,status:v.consistent&&v.total>0?'pass':'blocked',
      reason:v.consistent?(v.total?'列表与状态统计一致，历史单号需另行核对':'当前权限范围未查到记录'):'统计未返回或与列表不一致'})
   }catch{Object.assign(check,{status:'fail',reason:'请核对JusGO 授权及网络'})}
  }
  result.checks.push(check)
  return result
 }
 if(name==='tms_chat'){const scene=unsupportedScene(a.question);if(scene)return unavailableAnswer(scene);return chat(a,env,tools,(n,b)=>run(n,b,env,user))}
 if(['tms_sky','tms_4pl'].includes(name)&&a.number&&unsupportedScene(a.number))fail('当前业务真实接口尚未接通，不能使用海运数据替代')
 if(name==='tms_open')return {message:'请在 DSH 侧栏打开国际海空 TMS V9 工作台。'}
 if(['tms_follow','tms_check','tms_tasks'].includes(name)){
 if(!user)fail('请检查本机配置')
 const db=env.DB
 await db.prepare('CREATE TABLE IF NOT EXISTS tasks (owner TEXT,id TEXT,ref TEXT,who TEXT,what TEXT,due TEXT,done INTEGER,updated TEXT,PRIMARY KEY(owner,id))').run()
 await db.prepare('CREATE TABLE IF NOT EXISTS task_events (owner TEXT,task_id TEXT,event_id TEXT,kind TEXT,at TEXT,PRIMARY KEY(owner,event_id))').run()
 let now=new Date().toISOString()
 const event=async(id,kind)=>db.prepare('INSERT INTO task_events VALUES(?,?,?,?,?)').bind(user,id,crypto.randomUUID(),kind,now).run()

 if(name==='tms_follow'){
 if(!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(a.when)||!validDate(a.when.slice(0,10)))fail('检查时间无效')
 let id=crypto.randomUUID()
 await db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,0,?)').bind(user,id,a.ref,a.who,a.what,a.when,now).run()
 await event(id,'created')
 }
 if(name==='tms_check'){
 const existing=(await db.prepare('SELECT done FROM tasks WHERE owner=? AND id=?').bind(user,a.id).all()).results[0]
 if(!existing)fail('未找到跟进记录')
 if(existing.done!==+a.done){await db.prepare('UPDATE tasks SET done=?,updated=? WHERE owner=? AND id=?').bind(+a.done,now,user,a.id).run();await event(a.id,a.done?'completed':'reopened')}
 }
 const rows=(await db.prepare('SELECT id,ref,who,what,due,done,updated FROM tasks WHERE owner=? ORDER BY done,due').bind(user).all()).results
 const events=(await db.prepare('SELECT task_id,kind,at FROM task_events WHERE owner=? ORDER BY at DESC, rowid DESC').bind(user).all()).results
 return {rows:rows.map(r=>({...r,events:events.filter(e=>e.task_id===r.id).map(({kind,at})=>({kind,at}))}))}
 }
 if(name==='tms_schedule'&&(![a.pol,a.pod].every(x=>/^[A-Z]{2}[A-Z0-9]{3}$/.test(x))||a.pol===a.pod||!validDate(a.etd)))fail('请核对起运港、目的港五字码及开船日')
 return queryConnector(name,a,env)

}
async function rpc(j,env,user){
 let {method:m,id,params:p={}}=j,result
 const error=(code,message)=>({id,jsonrpc:'2.0',error:{code,message}})
 const capabilities={tools:{},resources:{}}
 if(m==='server/discover')result={supportedVersions:['2026-07-28'],capabilities}
 else if(m==='initialize')result={protocolVersion:p.protocolVersion||'2025-06-18',capabilities,serverInfo:{name:'jusgo-tms',version:VERSION}}
 else if(m==='ping')result={}
 else if(m==='tools/list')result={tools}
 else if(m==='resources/list')result={resources:[{uri,name:'JusGO TMS',mimeType:'text/html;profile=mcp-app'}]}
 else if(m==='resources/read'&&p.uri===uri)result={contents:[{uri,mimeType:'text/html;profile=mcp-app',text:HTML.replace('let embedded=false','let embedded=true')}]}
 else if(m==='tools/call'){
 try{const data=await run(p.name,p.arguments||{},env,user);result={structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]}}
 catch(e){result={isError:true,content:[{type:'text',text:/^(请|未|尚未|UAT|服务端|检查|当前业务)/.test(e.message)?e.message:'操作失败，请检查服务连接'}]}}
 }else return error(-32601,'Method not found')
 return {id,jsonrpc:'2.0',result:{resultType:'complete',ttlMs:0,cacheScope:'private',...result}}
}

export {tools, rpc}
