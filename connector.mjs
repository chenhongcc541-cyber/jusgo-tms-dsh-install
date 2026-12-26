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
 let rows=data.map(x=>{
  const fields=select(x,c.fields,allowed[name])
  if(name!=='tms_schedule'){const boxes=get(x,c.boxesPath);fields.boxes=Array.isArray(boxes)?boxes.map(b=>select(b,c.boxFields,'containerNo milestoneName milestoneCode time eventDesc')):[]}
  return fields
 })
 if(name==='tms_schedule'&&a.mode&&a.mode!=='all')rows=rows.filter(r=>String(r.isTransit)===(a.mode==='direct'?'0':'1'))
 return {source:name,mode:a.mode,pageMatches:rows.length,queriedAt:new Date().toISOString(),page:params.page,total:get(o,c.totalPath),pages:get(o,c.pagesPath),rows}
}
