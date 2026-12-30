import {booking,operations} from './booking.mjs'
import {readFileSync} from 'node:fs'
const HTML=readFileSync(new URL('./ui.html',import.meta.url),'utf8')
const str={type:"string",maxLength:100},page={type:"integer",minimum:0,maximum:9999},schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
import {planSpecs,plan} from './plan.mjs'
import {flowSpecs,flow} from './flows.mjs'
const specs={...planSpecs,...flowSpecs,
tms_orders:['JusGO 订舱单实时查询。number 订舱单号，留空查列表。',schema({number:str,page})],
tms_booking:['订舱详情及报价',schema({operation:{type:'string',enum:Object.keys(operations)},input:{type:'string',maxLength:16000},page},['operation'])],
tms_4pl:['4PL UAT 货主海运运单。number 为运单号，空查列表，page 从 0 开始',schema({number:str,page})],
tms_sky:['天眼 UAT 海运订阅，按主提单号、订舱号或箱号查。空查列表',schema({number:str,kind:{type:'string',enum:['MASTER_BILL','CONTAINER','BOOKING']},page})],
tms_schedule:['JusGO UAT 船期。五字港口代码，开船日期 YYYY-MM-DD，船司 SCAC 可选，四周内',schema({pol:str,pod:str,etd:str,carrier:str,mode:{type:'string',enum:['all','direct','transit']},page},['pol','pod','etd'])],
}
const uri='ui://jusgo/tms-v1.html'
const tools=Object.entries(specs).map(([name,[description,inputSchema]])=>({name,description,inputSchema,annotations:{readOnlyHint:!['tms_monitor','tms_convert_commit','tms_plan_commit','tms_booking_commit','tms_follow','tms_check'].includes(name),destructiveHint:['tms_plan_commit','tms_convert_commit','tms_booking_commit'].includes(name)},...(name==='tms_open'?{_meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri}}:{})}))
const fail=m=>{throw new Error(m)},pick=(o,ks)=>Object.fromEntries(ks.split(' ').filter(k=>['number','string'].includes(typeof o?.[k])).map(k=>[k,o[k]]))
async function run(name,a,env,user){
 if(!Object.hasOwn(specs,name))fail('未知工具')
 const s=specs[name][1]
 for(const k of s.required)if(a[k]==null||String(a[k]).trim()==='')fail('请补充 '+k)
 for(let [k,v] of Object.entries(a)){
 const t=s.properties[k];if(!Object.hasOwn(s.properties,k)||(t.type==='integer'?(!Number.isInteger(v)||v<0||v>9999):typeof v!==t.type)||v.length>t.maxLength||t.enum&&!t.enum.includes(v))fail('请核对 '+k)
 if(typeof v==='string')a[k]=v.trim()
 }
 const call=(n,b)=>run(n,b,env,user)
 if(Object.hasOwn(flowSpecs,name))return flow(name,a,env,user,call)
 if(name==='tms_plan')return plan(a,env)
 if(['tms_orders','tms_booking','tms_booking_commit'].includes(name))return booking(a,env)
 let p=a.page||0,client,path,body,base='https://uat.jusda.ai/api/',key=(name==='tms_schedule'?env.JUSGO_KEY:env.SKY_KEY)||env.JUSLINK_KEY
 if(name==='tms_4pl'){
 client='juslink_4pl_spm_app';key=env.FOURPL_KEY||env.JUSLINK_KEY;path='juslink-4pl-spm-app/shipment-orders/page-search-details?page='+p+'&size=10&sort=id,desc';body={isOwner:true,transportModeCodeEq:'TPM_SEA',...a.number&&{shipmentNoLike:a.number}}
 }else if(name==='tms_sky'){
 client='sky_vigil';path='sky-vigil-service/sea-subscription-record/page-search?page='+p+'&size=10';body=!a.number?{}:a.kind==='CONTAINER'?{containerNoIn:[a.number]}:a.kind==='BOOKING'?{bookingNoEq:a.number}:{masterBillNoEq:a.number}
 }else{
 if(![a.pol,a.pod].every(x=>/^[A-Z]{2}[A-Z0-9]{3}$/.test(x))||a.pol===a.pod||!/^\d{4}-\d\d-\d\d$/.test(a.etd)||!Number.isFinite(Date.parse(a.etd)))fail('请核对起运港、目的港五字码及开船日')
 client='jus_go';base='https://uat.jusda.cloud/api/';path='schedule-dynamic-management/schedule/search?page='+p+'&size=10';body={polCode:a.pol,podCode:a.pod,etd:a.etd,weeksOut:'4',...a.carrier&&{carrierCode:a.carrier},...a.mode&&a.mode!=='all'&&{isTransit:a.mode==='direct'?'0':'1'}}
 }
 if(!key)fail('未配置授权，请点击右上角授权')
 const r=await fetch(base+path,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,clientId:client,'Accept-Language':'zh-CN','Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)}).catch(()=>fail('UAT 网络连接失败或超时'))
 if(!r.ok)fail('UAT HTTP '+r.status)
 const o=await r.json().catch(()=>fail('UAT 未返回 JSON')),d=o.data??o
 if(o.success===false||!Array.isArray(d.content))fail('UAT 查询失败，请核对权限及条件')
 let rows=d.content.map(x=>{
 let boxes=(x.containers||[]).map(b=>pick(b,'containerNo milestoneName milestoneCode time eventDesc'))
 if(name==='tms_4pl')return {...pick(x,'shipmentNo waybillNo currentMilestoneCode logisticsOrderStatusCode traceUpdateTime'),...pick(x.transportInfo,'masterBill carrierName originStandardCode destinationStandardCode requiredTimeOfDeparture requiredTimeOfArrival etd eta atd ata delayReason'),milestones:(Array.isArray(x.milestones)?x.milestones:[]).slice(0,100).map(m=>({...pick(m,'name code'),actual:m.act?.time,estimated:m.est?.time})),boxes}
 if(name==='tms_sky')return {...pick(x,'masterBillNo bookingNo polFiveCode podFiveCode milestoneName eventDesc eventTime lastUpdatedTime eta carrierCode'),boxes}
 return pick(x,'solutionCode polTimeZone podTimeZone totalDuration scac vessel voyage polCode podCode etd eta transitTime isTransit cyCutoff siCutoff vgmCutoff bookingCutoff updateTime')
 })
 if(name==="tms_schedule"&&a.mode&&a.mode!=="all")rows=rows.filter(r=>String(r.isTransit)===(a.mode==="direct"?"0":"1"))
 return {source:client,mode:a.mode,pageMatches:rows.length,queriedAt:new Date().toISOString(),page:p,total:d.totalElements,pages:d.totalPages,rows}
}
async function rpc(j,env,user){
 let {method:m,id,params:p={}}=j,result
 const error=(code,message)=>({id,jsonrpc:'2.0',error:{code,message}})
 const capabilities={tools:{},resources:{}}
 if(m==='server/discover')result={supportedVersions:['2026-07-28'],capabilities}
 else if(m==='initialize')result={protocolVersion:p.protocolVersion||'2025-06-18',capabilities,serverInfo:{name:'jusgo-tms',version:'1.3.0'}}
 else if(m==='ping')result={}
 else if(m==='tools/list')result={tools}
 else if(m==='resources/list')result={resources:[{uri,name:'JusGO TMS',mimeType:'text/html;profile=mcp-app'}]}
 else if(m==='resources/read'&&p.uri===uri)result={contents:[{uri,mimeType:'text/html;profile=mcp-app',text:HTML.replace('let embedded=false','let embedded=true')}]}
 else if(m==='tools/call'){
 try{const data=await run(p.name,p.arguments||{},env,user);result={structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]}}
 catch(e){result={isError:true,content:[{type:'text',text:/^(请|未|UAT|服务端|检查)/.test(e.message)?e.message:'操作失败，请检查服务连接'}]}}
 }else return error(-32601,'Method not found')
 return {id,jsonrpc:'2.0',result:{resultType:'complete',ttlMs:0,cacheScope:'private',...result}}
}

export {tools, rpc, run}
