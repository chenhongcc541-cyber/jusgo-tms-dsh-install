// Read-only declarative integration adapter; no user credentials in configuration.
const keys={tms_4pl:'FOURPL_KEY',tms_sky:'SKY_KEY',tms_schedule:'JUSGO_KEY'}
const allowed={
 tms_4pl:'shipmentNo waybillNo currentMilestoneCode logisticsOrderStatusCode traceUpdateTime masterBill carrierName originStandardCode destinationStandardCode requiredTimeOfDeparture requiredTimeOfArrival etd eta atd ata delayReason',
 tms_sky:'masterBillNo bookingNo polFiveCode podFiveCode milestoneName eventDesc eventTime lastUpdatedTime eta carrierCode',
 tms_schedule:'scac vessel voyage polCode podCode etd eta transitTime isTransit cyCutoff siCutoff vgmCutoff bookingCutoff updateTime'
}
const get=(o,path)=>typeof path==='string'?path.split('.').filter(Boolean).reduce((v,k)=>v&&Object.hasOwn(v,k)?v[k]:undefined,o):undefined
const select=(o,mapping,fields)=>Object.fromEntries(fields.split(' ').flatMap(k=>{const v=get(o,mapping?.[k]);return ['string','number'].includes(typeof v)?[[k,v]]:[]}))
const fail=m=>{throw Error(m)}
function bodyValue(v,params){
 if(typeof v==='string'&&v.startsWith('$'))return params[v.slice(1)]
 if(Array.isArray(v)){const values=v.map(x=>bodyValue(x,params)).filter(x=>x!==undefined);return values.length?values:undefined}
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,bodyValue(x,params)]).filter(([,x])=>x!==undefined))
 return v
}
// A dictionary belongs to the current credential and transport group. Never reuse across requests.
const clean=x=>typeof x==='string'?x.trim():''
const nameText=x=>{const s=clean(x);return s&&!/^(?:未知|暂无节点|待确认|节点待核实|证据不足|[-—]|[A-Z_0-9]+)$/.test(s)?s:''}
const seaGroups=x=>({
 TPM_SEA:['TPM_CONTAINER','TPM_SEA'],TPM_CONTAINER:['TPM_CONTAINER']
})[clean(x.transportInfo?.transportModeCode)||'TPM_SEA']
async function dictionaries(data,url,headers,signal){
 const groups=new Set()
 for(const x of data){
  if(!x.currentMilestoneCode&&!x.containers?.some?.(b=>b?.milestoneCode))continue
  const modes=seaGroups(x)
  if(Array.isArray(modes))for(const mode of modes)groups.add(mode)
 }
 const dict=new Map()
 await Promise.all([...groups].map(async group=>{
  const path='/api/juslink-sccp-milestone/tenants/me/groups/4PL_'+group+'/milestones'
  try{
   const r=await fetch(new URL(path,url.origin),{method:'GET',headers,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(6000)]):AbortSignal.timeout(6000)})
   if(!r.ok)return
   const raw=await r.json(),entries=Array.isArray(raw)?raw:raw?.success===true?raw.data:null
   if(!Array.isArray(entries))return
   const names=new Map()
   for(const item of entries){
    const code=clean(item?.code),title=nameText(item?.name)
    if(code&&title)names.set(code,names.has(code)&&names.get(code)!==title?null:title)
   }
   dict.set(group,names)
  }catch{ /* The authenticated shipment response remains usable. */ }
 }))
 signal?.throwIfAborted()
 return dict
}
function resolveNodes(raw,row,dict){
 const groups=seaGroups(raw)
 const lookup=code=>{
  if(!code||!Array.isArray(groups))return ''
  for(const group of groups){
   const names=dict.get(group)
   if(names?.has(code))return names.get(code)||''
  }
  return ''
 }
 const code=clean(raw.currentMilestoneCode)
 const nodes=Array.isArray(raw.milestones)?raw.milestones:[]
 const matches=code?nodes.filter(n=>clean(n?.code)===code):[]
 const explicit=[...new Set(matches.map(n=>nameText(n.name)).filter(Boolean))]
 const label=lookup(code)
 const title=label||nameText(raw.currentMilestoneName)||(explicit.length===1?explicit[0]:'')
 if(title){row.milestoneName=title;row.nodeSource=label?'dictionary':'detail'}
 else if(code)row.nodeSource=Array.isArray(groups)&&groups.some(g=>!dict.has(g))?'fetchFailed':'unmapped'
 for(const b of row.boxes){
  const name=lookup(clean(b.milestoneCode))||nameText(b.milestoneName)
  if(name)b.milestoneName=name
 }
}
export async function queryConnector(name,a,env){
 const secret=env[keys[name]]||env.JUSLINK_KEY
 if(!secret)fail('尚未完成业务授权，请连接智链')
 const c=env.CONNECTORS?.[name]
 if(!c)fail('未配置本机业务连接，请联系插件管理员')
 let url
 try{url=new URL(c.url)}catch{fail('请检查本机业务连接地址')}
 if(url.protocol!=='https:'||url.username||url.password||url.hash)fail('请配置合法 HTTPS 业务接口')
 const params={kind:'MASTER_BILL',mode:'all',...Object.fromEntries(Object.entries(a).filter(([,v])=>v!=='')),page:a.page||0}
 for(const [k,v] of Object.entries(c.query||{})){
  const x=bodyValue(v,params)
  if(x!==undefined)url.searchParams.set(k,String(x))
 }
 let template={...c.body}
 for(const rule of c.rules||[]){
  if(Object.entries(rule.when||{}).every(([k,v])=>params[k]===v))Object.assign(template,rule.body)
 }
 const body=bodyValue(template,params)
 const r=await fetch(url,{method:'POST',redirect:'error',headers:{...c.headers,Authorization:'Bearer '+secret,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:env.QA_SIGNAL?AbortSignal.any([env.QA_SIGNAL,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)}).catch(()=>fail('服务端连接失败或超时'))
 if(!r.ok)fail('服务端 HTTP '+r.status)
 const o=await r.json().catch(()=>fail('服务端未返回 JSON'))
 const data=get(o,c.rowsPath)
 if((c.successPath&&get(o,c.successPath)===false)||!Array.isArray(data))fail('服务端查询失败，请核对权限及条件')
 const dict=name==='tms_4pl'?await dictionaries(data,url,{...c.headers,Accept:'application/json',Authorization:'Bearer '+secret},env.QA_SIGNAL):null
 let rows=data.map(x=>{
  const fields=select(x,c.fields,allowed[name])
  if(name!=='tms_schedule'){const boxes=get(x,c.boxesPath);fields.boxes=Array.isArray(boxes)?boxes.map(b=>select(b,c.boxFields,'containerNo milestoneName milestoneCode time eventDesc')):[]}
  if(dict)resolveNodes(x,fields,dict)
  return fields
 })
 if(name==='tms_schedule'&&a.mode&&a.mode!=='all')rows=rows.filter(r=>String(r.isTransit)===(a.mode==='direct'?'0':'1'))
 return {source:name,mode:a.mode,pageMatches:rows.length,queriedAt:new Date().toISOString(),page:params.page,total:get(o,c.totalPath),pages:get(o,c.pagesPath),rows}
}
