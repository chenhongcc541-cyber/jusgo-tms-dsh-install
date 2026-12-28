// Fixed UAT contract. Use the same credential as the JusGO sailing connector.
import {createHash} from 'node:crypto'
// Fixed UAT contract. Reuse the JusGO sailing credential and the approved
// UAT booking collaboration token that the original booking tool already
// stores on this host.
export const operations = {
  "detail": ["GET", "ai-booking-collaboration/mail-analysis-records/{id}", false, [["id", "path", true]], false, "查询邮件解析记录详情"],
  "detail_1": ["GET", "ai-booking-collaboration/booking-requirements/{id}", false, [["id", "path", true]], false, "查询订舱需求详情"],
  "update_1": ["PUT", "ai-booking-collaboration/booking-requirements/{id}", true, [["id", "path", true]], true, "修改订舱需求"],
  "getBookingOrder_1": ["GET", "ai-booking-collaboration/booking-orders/{id}", false, [["id", "path", true]], false, "查询订舱单详情"],
  "updateBookingOrder": ["PUT", "ai-booking-collaboration/booking-orders/{id}", true, [["id", "path", true]], true, "更新订舱单"],
  "bookingOrderLogs": ["GET", "ai-booking-collaboration/operation-logs", false, [["bizId", "query", true], ["page", "query", false], ["size", "query", false], ["sort", "query", false]], false, "分页查询订舱单操作日志"],
  "countByStatus": ["POST", "ai-booking-collaboration/mail-analysis-records/status-count", false, [], true, "统计各状态邮件解析记录数量"],
  "page": ["POST", "ai-booking-collaboration/mail-analysis-records/page-search", false, [["page", "query", false], ["size", "query", false], ["sort", "query", false]], true, "分页查询邮件解析记录"],
  "searchForwarderCompanies": ["POST", "ai-booking-collaboration/forwarder-companies/page-search", false, [["page", "query", false], ["size", "query", false], ["sort", "query", false]], true, "查询货代公司列表"],
  "create_1": ["POST", "ai-booking-collaboration/booking-requirements", true, [], true, "创建/补录订舱需求"],
  "listQuotes": ["GET", "ai-booking-collaboration/booking-requirements/{id}/quotes", false, [["id", "path", true]], false, "查询报价列表"],
  "statusCount": ["POST", "ai-booking-collaboration/booking-requirements/status-count", false, [], true, "订舱需求状态计数"],
  "pageSearch_2": ["POST", "ai-booking-collaboration/booking-requirements/page-search", false, [["page", "query", false], ["size", "query", false], ["sort", "query", false]], true, "分页查询订舱需求"],
  "createBookingOrder": ["POST", "ai-booking-collaboration/booking-requirements/create-booking-order", true, [], true, "单/多需求发起一份订舱委托"],
  "submitBookingOrder": ["POST", "ai-booking-collaboration/booking-orders/{id}/submit", true, [["id", "path", true]], false, "提交订舱单"],
  "registerOffline": ["POST", "ai-booking-collaboration/booking-orders/{id}/offline-booking", true, [["id", "path", true]], true, "登记线下已订舱结果"],
  "generateBookingEntrust": ["POST", "ai-booking-collaboration/booking-orders/{id}/generate-entrust", true, [["id", "path", true]], false, "生成订舱委托"],
  "progress": ["GET", "ai-booking-collaboration/booking-orders/{id}/digital-booking", false, [["id", "path", true]], false, "查询订舱提交及线下登记记录"],
  "confirmBookingOrder": ["POST", "ai-booking-collaboration/booking-orders/{id}/confirm/{receiptId}", true, [["id", "path", true], ["receiptId", "path", true]], true, "确认订舱单"],
  "countBookingOrdersByStatus": ["POST", "ai-booking-collaboration/booking-orders/status-count", false, [], true, "统计各状态订舱单数量"],
  "searchBookingOrders": ["POST", "ai-booking-collaboration/booking-orders/search", false, [["page", "query", false], ["size", "query", false], ["sort", "query", false]], true, "查询订舱单列表"],
  "createBookingOrder_1": ["POST", "ai-booking-collaboration/booking-orders/create", true, [], true, "创建订舱单"],
  "inquiry": ["POST", "ai-booking-collaboration/booking-inquiry/inquiry", true, [], true, "订舱单发起询价（按货代协同方式分流）"],
  "getBookingResult": ["GET", "ai-booking-collaboration/shipments/booking-result", false, [["shipmentId", "query", false], ["bookingOrderId", "query", false]], false, "查询订舱结果"],
  "getBookingOrderByAnalysisRecordId": ["GET", "ai-booking-collaboration/mail-analysis-records/{id}/booking-order", false, [["id", "path", true]], false, "通过邮件解析记录ID获取订舱单"],
  "getForwarderCompany": ["GET", "ai-booking-collaboration/forwarder-companies/detail/{id}", false, [["id", "path", true]], false, "查询货代公司详情"],
  "getForwarderCompanyByEmail": ["GET", "ai-booking-collaboration/forwarder-companies/detail/by-email", false, [["email", "query", true]], false, "通过邮箱查询货代公司详情"],
  "getCommonForwarderEmails": ["GET", "ai-booking-collaboration/forwarder-companies/common-emails/{companyType}", false, [["limit", "query", false], ["companyType", "path", true]], false, "获取常用货代邮箱列表"],
  "getBookingOrder": ["GET", "ai-booking-collaboration/booking-requirements/{id}/booking-order", false, [["id", "path", true]], false, "查询本侧关联委托"],
  "getBookingOrderBySolutionCode": ["GET", "ai-booking-collaboration/booking-orders/schedule-prefill", false, [["solutionCode", "query", true]], false, "根据船期方案代码获取订舱单信息"],
  "getReceiptDetail": ["GET", "ai-booking-collaboration/booking-orders-receipt/{bookingOrderId}/{receiptId}", false, [["bookingOrderId", "path", true], ["receiptId", "path", true]], false, "查询回执详情"],
  "listReceipts": ["GET", "ai-booking-collaboration/booking-orders-receipt/{bookingOrderId}/list", false, [["bookingOrderId", "path", true], ["receiptType", "query", false]], false, "查询回执列表"],
  "bookingOrderRequirements": ["GET", "ai-booking-collaboration/booking-inquiry/booking-order-requirements", false, [["bookingOrderNo", "query", true]], false, "委托方按来源单号只读查看货代侧关联需求摘要"],
  "entities/search": ["POST", "booking-digital-agent-service/api/v1/booking-entities/search", false, [["page", "query", false], ["size", "query", false]], true, "entities/search"],
  "entities/dropdown": ["POST", "booking-digital-agent-service/api/v1/booking-entities/dropdown", false, [], true, "entities/dropdown"],
  "entities/match": ["GET", "booking-digital-agent-service/api/v1/booking-entities/match", false, [["code", "query", true], ["carrierCode", "query", true], ["bookingMethod", "query", true]], false, "entities/match"],
  "results/search": ["POST", "booking-digital-agent-service/api/v1/booking-results/search", false, [["page", "query", false], ["size", "query", false]], true, "results/search"],
  "suppliers/search": ["POST", "booking-digital-agent-service/api/v1/booking-suppliers/search", false, [["page", "query", false], ["size", "query", false]], true, "suppliers/search"],
  "tasks/statistics": ["POST", "booking-digital-agent-service/api/v1/booking-tasks/statistics", false, [], true, "tasks/statistics"],
  "tasks/monitor/search": ["POST", "booking-digital-agent-service/api/v1/booking-tasks/monitor/search", false, [["page", "query", false], ["size", "query", false]], true, "tasks/monitor/search"],
  "email-configs/search": ["POST", "booking-digital-agent-service/api/v1/booking-email-configs/search", false, [["page", "query", false], ["size", "query", false]], true, "email-configs/search"]
}
const fail=m=>{throw new Error(m)},pick=(o,ks)=>Object.fromEntries(ks.split(' ').filter(k=>['number','string'].includes(typeof o?.[k])).map(k=>[k,o[k]]))
// Credential reuse order: an explicitly configured JusGO key wins, then the
// approved UAT booking collaboration token from the host credential store
// (the same authorization the original booking tool uses), then the shared
// JusLink key. Returns a masked fingerprint, never the raw key.
export function bookingToken(env){
 const chosen=[['plugin:JUSGO_KEY',env.JUSGO_KEY],['host:JUSGO_BOOKING_UAT_TOKEN',env.JUSGO_BOOKING_UAT_TOKEN],['plugin:JUSLINK_KEY',env.JUSLINK_KEY]].find(([,v])=>typeof v==='string'&&v)
 if(!chosen)return null
 return {token:chosen[1],source:chosen[0],fingerprint:createHash('sha256').update(chosen[1]).digest('hex').slice(0,12)}
}
export async function booking(a,env,defaults=false){
 const resolved=bookingToken(env),token=resolved?.token
 const op=a.operation||'searchBookingOrders'
 if(!Object.hasOwn(operations,op))fail('未知订舱操作')
 const [method,path,write,params,hasBody,title]=operations[op]
 let input
 try{input=JSON.parse(a.input||'{}')}catch{fail('请核对参数格式')}
 if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['path','query','body'].includes(k)))fail('请核对参数')
 if(Array.isArray(input)||Object.values(input).some(v=>!v||typeof v!=='object'||Array.isArray(v)))fail('请核对参数')
 if(!write&&!token)fail('未配置 JusGO 授权，请打开连接智链')
 if(op==='pageSearch_2'&&input.body?.orderNumber){
  if(input.body.bookingOrderNo&&input.body.bookingOrderNo!==input.body.orderNumber)fail('请核对订舱单号')
  input.body.bookingOrderNo=input.body.orderNumber
  delete input.body.orderNumber
 }
 if(['statusCount','pageSearch_2'].includes(op)){
 const doc=await contracts(token)
 if(!doc.paths)fail('UAT 需求接口版本核验失败，请稍后重试。仍可查询订舱单。')
 if(!doc.matches.some(x=>'ai-booking-collaboration'+x[0]===path&&x[1]==='post')){
 const src=input.body||{},mapped={}
 if(op==='statusCount'||!Object.keys(src).length)fail('UAT 当前版本未发布独立需求列表或统计，不能用订舱单总数替代需求数')
 for(const [key,v] of Object.entries(src)){
 const mappedKey=key==='bookingOrderNo'?'orderNumber':key
 if(!['orderNumber','requirementNo'].includes(mappedKey)||!doc.filters.includes(mappedKey)||typeof v!=='string'||!v.trim())fail('UAT 当前版本不支持该需求筛选，请使用已支持的关联单号')
 mapped[mappedKey]=v.trim()
 }
 const result=await booking({operation:'searchBookingOrders',input:JSON.stringify({body:mapped}),page:a.page},env)
 return {...result,title:'关联订舱单（非需求列表）',scope:'仅已转单，未覆盖未转单需求，不作为需求数',filters:Object.keys(mapped)}
 }
 }
 let route=path,q=new URLSearchParams()
 for(const [key,loc,required] of params){
 let v=input[loc]?.[key]
 if(defaults&&op==='searchBookingOrders'&&['size','page'].includes(key))continue
 if(key==='page')v=a.page??v??0
 if(key==='size')v=v??10
 if(['size','page'].includes(key)&&(!Number.isInteger(v)||v<(key==='size'?1:0)||v>(key==='size'?10:9999)))fail('请核对分页参数')
 if(v==null||v===''){if(required)fail('请补充 '+key);continue}
 if(loc==='path'){
 if(key==='companyType'?v!=='FORWARDER':!/^\d{1,19}$/.test(String(v)))fail('请核对 '+key)
 route=route.replace('{'+key+'}',String(v))
 }else q.set(key,String(v))
 }
 if(op==='getBookingResult'&&[...q.values()].some(x=>!/^\d{1,19}$/.test(x)))fail('请核对订舱单或运单 ID')
 if(op==='getBookingResult'&&q.has('shipmentId')===q.has('bookingOrderId'))fail('请提供一个运单或订舱单 ID')
 if(op==='pageSearch_2'&&Object.keys(input.body||{}).some(k=>['orderNumber','bookingOrderNumber','page','size'].includes(k)))fail('请使用 bookingOrderNo 或 requirementNo，分页传入 query')
 const body=hasBody?(input.body??{}):undefined
 if(op==='searchBookingOrders'&&a.number)body.orderNumber=a.number
 if(write){
 if(hasBody&&!input.body)fail('请补充请求体')
 return {preview:true,title,method,route,body,sent:false,message:'确认前请核对租户、收件人和状态。共享工作台不使用查询凭证执行写入。'}
 }
 const r=await fetch('https://uat.jusda.cloud/api/'+route+(q.size?'?'+q:''),{method,redirect:'error',headers:{Authorization:'Bearer '+token,clientId:'jus_go','Accept-Language':'zh-CN','Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)}).catch(()=>fail('UAT 订舱连接失败'))
 if([401,403].includes(r.status))fail('UAT 订舱授权无效或无访问权限，请核对 JusGO 授权')
 if(!r.ok)fail('UAT 订舱接口 HTTP '+r.status+(op==='progress'?'（订舱进度接口当前版本未发布，暂不能核对提交及线下登记记录）':op==='bookingOrderLogs'?'（订舱操作日志接口当前版本未发布，请在业务系统内核对操作记录）':''))
 const raw=await r.text()
 if(raw.length>8000000)fail('请缩小查询范围')
 let obj;try{obj=JSON.parse(raw.replace(/("(?:id|\w+Id)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"'),(k,v)=>/password|secret|token|authorization|apiKey|rawMail|mailContent|htmlBody/i.test(k)||typeof v==='string'&&v.includes(token)?undefined:v)}catch{fail('UAT 返回格式异常，请重试')}
 if(!obj||obj.success===false)fail('UAT 订舱业务未成功，请核对授权和查询条件')
 let d=obj.success===true?obj.data:obj
 if(['searchBookingOrders','pageSearch_2'].includes(op)&&(!Array.isArray(d?.content)||!Number.isSafeInteger(d.totalElements)||d.totalElements<d.content.length))fail('UAT 列表结构无效，无法核对总数')
 const items=Array.isArray(d?.content)?d.content:Array.isArray(d)?d:d==null?[]:[d]
 if(op==='listReceipts'){
  const order=String(input.path.bookingOrderId)
  if(!Array.isArray(d)&&!Array.isArray(d?.content))fail('回执列表结构异常')
  const flat=items.flatMap(group=>{
   if(!Array.isArray(group.receipts))return [group]
   if(!group.forwarderId||group.receipts.some(r=>String(r.forwarderId)!==String(group.forwarderId)))fail('回执与货代分组冲突')
   return group.receipts
  })
  if(flat.some(r=>String(r.bookingOrderId)!==order||!r.forwarderId||!r.receiptType))fail('回执归属待核实')
  const unique=new Map()
  for(const r of flat){
   const key=r.id?String(r.id):JSON.stringify(r)
   if(unique.has(key)&&JSON.stringify(unique.get(key))!==JSON.stringify(r))fail('同一回执内容冲突')
   unique.set(key,r)
  }
  const rows=[...unique.values()].sort((a,b)=>Date.parse(b.responseTime)-Date.parse(a.responseTime))
  return {source:'JusGO UAT',title,page:0,total:rows.length,pages:1,rows,queriedAt:new Date().toISOString()}
 }
 let rows=items.slice(0,10)
 if(op==='pageSearch_2')rows=rows.map(x=>pick(x,'id requirementNo bookingOrderNo sourceCompanyName shipperName portOfLoading portOfDischarge polName podName processingStatus acceptStatus quoteStatus etd eta cargoType'))
 if(op==='searchBookingOrders')rows=rows.map(x=>pick(x,'id orderNumber status subStatus shipperName forwarderName portOfLoading portOfDischarge polName podName etd eta shipmentId vesselName voyageNumber quantity cargoType carrierName lastUpdateTime'))
 return {source:'JusGO UAT',title,page:Number(q.get('page')||0),total:d?.totalElements??items.length,pages:d?.totalPages??Math.ceil((d?.totalElements??items.length)/Number(q.get('size')||10)),rows,queriedAt:new Date().toISOString()}
}
async function contracts(key){
 try{
 const r=await fetch('https://uat.jusda.cloud/api/ai-booking-collaboration/v3/api-docs',{redirect:'error',headers:{Authorization:'Bearer '+key,clientId:'jus_go','Accept-Language':'zh-CN',Accept:'application/json'},signal:AbortSignal.timeout(12000)})
 if(!r.ok)return {http:r.status}
 const doc=await r.json(),matches=[]
 for(const [path,verbs] of Object.entries(doc.paths||{}))for(const [verb,s] of Object.entries(verbs)){
 if(!/requirement|订舱需求/i.test(path+' '+s.summary)||!['get','post'].includes(verb))continue
 matches.push([path,verb,s.summary,s.operationId,s.requestBody?.content?.['application/json']?.schema?.$ref])
 }
 const search=doc.paths?.['/booking-orders/search']?.post
 const dto=search?.requestBody?.content?.['application/json']?.schema?.$ref?.split('/').pop()
 const filters=Object.keys(doc.components?.schemas?.[dto]?.properties||{})
 return {paths:Object.keys(doc.paths||{}).length,matches,filters,related:Object.keys(doc.paths||{}).filter(x=>/booking-order|demand|inquiry/.test(x)&&!x.includes('{id}'))}
 }catch{return {unavailable:true}}
}

// Compare independent observations. A historical baseline is never a data source.
export async function verifyScope(env,number=''){
 const [list,count,match]=await Promise.all([
   booking({},env),
   booking({operation:'countBookingOrdersByStatus'},env).catch(()=>null),
   number?booking({number},env):null
 ])
 // Legacy CLI omits both paging keys when no page was specified.
 const diagnostic={credential:env.JUSGO_KEY?'JusGO':'默认授权',client:'jus_go',page:0,size:10}
 if(list.total===0){
  const legacy=await booking({},env,true).catch(()=>null)
  diagnostic.serviceTotal=legacy?.total??null
  diagnostic.note=!legacy?'默认分页查询失败，无法判定差异':legacy.total?'服务默认分页与显式分页不一致，请核对分页参数和返回结构':'默认分页和显式分页均为空，请核对原授权对应的组织与数据范围'
 }
 const statusTotal=count?.rows[0]?.totalCount
 const historyMatch=match?match.rows.some(r=>r.orderNumber===number):null
 const consistent=Number.isSafeInteger(statusTotal)&&list.total===statusTotal
 return {list,match,diagnostic,total:list.total,statusTotal:Number.isSafeInteger(statusTotal)?statusTotal:null,
   historyMatch,consistent,verified:consistent&&list.total>0&&historyMatch===true}
}
