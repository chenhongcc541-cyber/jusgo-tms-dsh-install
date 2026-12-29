// Only the panel can request a review. No commit operation is exposed to the model.
import {createHash,randomUUID} from 'node:crypto'
import {booking,bookingToken} from './booking.mjs'
const fail=m=>{throw Error(m)}
// Same reuse chain as the read path: explicit JusGO key, host UAT booking
// token, then the shared JusLink key.
const tokenOf=e=>bookingToken(e)?.token
const fingerprint=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const text=(s,max=160)=>typeof s==='string'&&s.trim().length<=max?s.trim():''
const id=x=>/^[1-9]\d{0,18}$/.test(String(x))&&BigInt(x)<=9223372036854775807n?String(x):fail('请核对业务 ID')
const detail=(env,key)=>booking({operation:'getBookingOrder_1',input:JSON.stringify({path:{id:key}})},env).then(x=>x.rows[0])
function day(s){
 if(!/^\d{4}-\d\d-\d\d$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail('请核对日期')
 // The UAT contract uses LocalDateTime: dates must carry Beijing wall-clock
 // values without a textual offset, otherwise the gateway rejects the JSON.
 return s+'T00:00:00'
}
function beijingWall(base){
 const shifted=base+28800000
 if(!Number.isFinite(shifted))fail('请核对船期时间')
 return new Date(shifted).toISOString().slice(0,19)
}
function instant(v){
 if(typeof v==='number'&&v>1e12&&Number.isFinite(new Date(v).getTime()))return beijingWall(v)
 if(typeof v==='string'&&v.length===10)return day(v)
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(v)||!Number.isFinite(Date.parse(v)))fail('请核对船期时间')
 // Convert any aware instant to its Beijing wall clock; naive values are
 // already Beijing local and are passed through untouched.
 if(/Z$|[+-]\d\d:\d\d$/.test(v))return beijingWall(Date.parse(v))
 return v.replace(' ','T')
}
export function draftBody(request={},sailing){
 const shipperName=text(request.company),cargoDescription=text(request.cargo)
 const portOfLoading=text(request.pol).toUpperCase(),portOfDischarge=text(request.pod).toUpperCase()
 if(!shipperName||!cargoDescription||!request.date||!request.boxes)fail('请补全货主、出货日期、货物和箱型箱量')
 if(![portOfLoading,portOfDischarge].every(v=>/^[A-Z]{2}[A-Z0-9]{3}$/.test(v))||portOfLoading===portOfDischarge)fail('请填写两个不同的港口五字码')
 const containers=text(request.boxes).toUpperCase().split(/[,，+、]/).map(part=>{
  const pieces=part.trim().split(/\s*[X×*]\s*|\s+/)
  if(/^\d+$/.test(pieces[0]))pieces.reverse()
  if(pieces.length!==2||!/^(20|40|45)(GP|HC|HQ|RF|OT|FR)$/.test(pieces[0])||!/^\d{1,4}$/.test(pieces[1])||!Number(pieces[1]))fail('请按 2×40HQ 或 20GP×1 填写箱型箱量，多项用逗号分隔')
  return {containerType:pieces[0],containerTypeCode:pieces[0],quantity:Number(pieces[1])}
 })
 const out={shipperName,portOfLoading,portOfDischarge,cargoDescription,cargoReadyDate:day(request.date),loadingType:'FCL',
  containers,quantity:containers.reduce((n,x)=>n+x.quantity,0),submit:false}
 if(sailing){
  if(sailing.polCode!==portOfLoading||sailing.podCode!==portOfDischarge)fail('请重新选择与港口匹配的船期')
  out.etd=instant(sailing.etd)
  if(sailing.eta)out.eta=instant(sailing.eta)
  for(const [k,v] of [['vesselName',sailing.vessel],['voyageNumber',sailing.voyage],['designatedCarrier',sailing.scac]])if(text(v))out[k]=text(v)
 }
 return out
}
async function forwarder(env,value){
 const key=id(value)
 const f=(await booking({operation:'getForwarderCompany',input:JSON.stringify({path:{id:key}})},env)).rows[0]
 if(String(f?.id)!==key||!text(f.companyName)||!/^\S+@[^@\s;,]+\.[^@\s;,]+$/.test(f.email||'')||/[;,]/.test(f.email)||f.collaborationMode!=='EMAIL_COLLABORATION')fail('请核对货代的邮件协同方式和主邮箱')
 return {forwarderId:key,forwarderName:f.companyName,emailToForwarder:f.email}
}
function singleRecipient(row){
 // Drafts return the delegate only inside forwarders before the first dispatch.
 const list=row.forwarders||[]
 const addr=row.emailToForwarder||list[0]?.email
 const owner=String(row.forwarderId??list[0]?.forwarderId??"")
 const cc=(row.emailCc||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)
 const files=row.attachments||[]
 return addr&&cc.length<=20&&new Set([addr.toLowerCase(),...cc]).size===cc.length+1&&cc.every(x=>/^[^@,;\s]+@[^@,;\s]+\.[^@,;\s]+$/.test(x))&&
  Array.isArray(files)&&files.length<=30&&files.every(f=>/^\d{1,19}$/.test(String(f.id))&&text(f.fileName,255)&&Number.isSafeInteger(f.fileSize)&&f.fileSize>0)&&
  list.length<=1&&list.every(f=>f.email===addr&&(!f.ccEmails||f.ccEmails===row.emailCc)&&String(f.forwarderId)===owner)
}
const draft=r=>r?.status==='DRAFT'&&(!r.subStatus||r.subStatus==='DRAFT')
const summary=r=>Object.fromEntries(['orderNumber','status','shipperName','portOfLoading','portOfDischarge','cargoDescription','cargoReadyDate','etd','eta','vesselName','voyageNumber','designatedCarrier','quantity','forwarderName','emailToForwarder'].map(k=>[k,r[k]]).filter(([,x])=>x!=null))
const describe=r=>({...summary(r),boxes:r.containers?.map(x=>(x.containerTypeCode||x.containerType)+' × '+x.quantity).join('，')})
const resultKeys=['soNumber','vesselName','voyageNumber','etd','eta']
async function resultFor(env,query){
 const d=await booking({operation:'getBookingResult',input:JSON.stringify({query})},env)
 if(d.rows.length!==1)fail('请核对唯一的订舱结果')
 return d.rows[0]
}
async function resultReview(env,a){
 const key=id(a.id),row=await detail(env,key)
 if(String(row?.id)!==key||!row.orderNumber||row.orderNumber!==a.number||!row.confirmedReceiptId||draft(row)||/CANCEL|REJECT|FAIL|CLOSED/.test(row.status||''))fail('请先核实当前订舱单与确认回执')
 const original=await resultFor(env,{bookingOrderId:key})
 const shipment=id(original.shipmentId),rid=id(row.confirmedReceiptId)
 if(shipment!==id(a.shipmentId)||rid!==id(a.receiptId))fail('请重新核对关联运单及回执')
 const second=await resultFor(env,{shipmentId:shipment})
 if([original,second].some(r=>String(r.shipmentId)!==shipment||String(r.confirmedReceiptId)!==rid||!['portOfLoading','portOfDischarge'].every(k=>row[k]&&row[k]===r[k]))||resultKeys.some(k=>original[k]!==second[k]))fail('请核实运单、订舱结果及回执，当前存在冲突')
 const body={}
 for(const k of resultKeys){
  const value=text(a.values?.[k],100)
  if(!value)continue
  if(original[k])fail('请勿覆盖已有订舱结果')
  if(['etd','eta'].includes(k)){
   if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))fail('请按北京时间核对日期')
   day(value.slice(0,10))
   body[k]=instant(value)
  }else body[k]=value
 }
 if(Object.keys(a.values||{}).some(k=>!resultKeys.includes(k)))fail('请核对结果字段')
 if(!Object.keys(body).length)fail('请补充缺失的订舱结果')
 const merged={...original,...body}
 if(merged.eta&&merged.etd&&!(Date.parse(instant(merged.eta))>=Date.parse(instant(merged.etd))))fail('请核对预计离港及到港时间')
 return {action:'result',key,shipment,rid,body,revision:fingerprint([row,original]),review:{orderNumber:row.orderNumber,receiptId:rid,shipmentId:shipment,...body}}
}
async function verifyResult(env,op){
 const out=await Promise.all([resultFor(env,{bookingOrderId:op.key}),resultFor(env,{shipmentId:op.shipment})])
 return out.every(r=>String(r.shipmentId)===op.shipment&&String(r.confirmedReceiptId)===op.rid&&Object.entries(op.body).every(([k,v])=>['eta','etd'].includes(k)?Date.parse(instant(r[k]))===Date.parse(v):r[k]===v))
}

async function prepare(env,a){
 if(a.action==='result')return resultReview(env,a)
 if(a.action==='create'){
  const body=draftBody(a.request,a.sailing)
  // The UAT create contract takes the delegate as a forwarders list.
 if(a.forwarderId)body.forwarders=[await forwarder(env,a.forwarderId)]
  if(a.replacing){
   const replacement=body.forwarders?.[0],source=await detail(env,id(a.replacing.id))
   if(!source?.forwarderId||String(source.id)!==String(a.replacing.id)||source.orderNumber!==a.replacing.number||!['CANCELLED','CANCELED','REJECTED','BOOKING_FAILED','FAILED','CLOSED'].includes(source.status)||!replacement||String(replacement.forwarderId)===String(source.forwarderId))fail('请核实原单已终止并选用不同货代')
  }
  const {portOfLoading,portOfDischarge}=body
  const d=await booking({operation:'searchBookingOrders',input:JSON.stringify({body:{portOfLoading,portOfDischarge},query:{sort:'createdTime,desc'}})},env)
  const similar=d.rows.filter(r=>r.shipperName===body.shipperName&&r.portOfLoading===portOfLoading&&r.portOfDischarge===portOfDischarge)
  return {action:a.action,body,review:{...describe(body),forwarderName:body.forwarders?.[0]?.forwarderName,emailToForwarder:body.forwarders?.[0]?.emailToForwarder,replacing:a.replacing?.number,similar:similar.map(r=>r.orderNumber).filter(Boolean),checked:d.rows.length,total:d.total}}
 }
 if(['accept','cancel','rebook'].includes(a.action)){
  const key=id(a.id),row=await detail(env,key)
  if(String(row?.id)!==key||!row.orderNumber||row.orderNumber!==a.number||!row.status)fail('请核对当前订舱单号及状态')
  const base={action:a.action,key,revision:fingerprint(row),review:describe(row)}
  const terminal=/^(CANCELLED|CANCELED|REJECTED|BOOKING_FAILED|FAILED|CLOSED)$/.test(row.status)
  if(a.action==='rebook'){
   if(!terminal)fail('请先核对原单已终止，避免重复订舱')
   return base
  }
  if(terminal||draft(row))fail('请核对订舱单当前状态')
  if(a.action==='cancel'){
   const reason=text(a.reason)
   if(!reason||a.typedNumber!==row.orderNumber)fail('请完整输入原单号及取消原因')
   return {...base,body:{reason},review:{...base.review,reason}}
  }
  if(row.confirmedReceiptId)fail('请核对已有确认记录，不能重复选择')
  const rid=id(a.receiptId)
  const r=(await booking({operation:'getReceiptDetail',input:JSON.stringify({path:{bookingOrderId:key,receiptId:rid}})},env)).rows[0]
  if(String(r?.id)!==rid||String(r.bookingOrderId)!==key||!r.forwarderId||String(r.forwarderId)!==String(row.forwarderId)||r.canBeConfirmed!==true||r.isExpired!==false||r.status!=='PENDING'||!['ACCEPT','QUOTE','CONFIRM'].includes(r.receiptType))fail('请核对同单同货代的有效待确认回执')
  if(r.expiryTime&&!(Date.parse(r.expiryTime)>Date.now()))fail('请核对回执有效期')
  if(['portOfLoading','portOfDischarge'].some(k=>!row[k]||r[k]!==row[k]))fail('请核对回执航线')
  const costs=r.costDetails
  if(!Array.isArray(costs)||costs.some(c=>!c.feeItemName||!c.currency||!c.billingUnit||typeof c.unitPrice!=='number'||c.unitPrice<0||typeof c.billingQuantity!=='number'||!(c.billingQuantity>0)||c.isOptional===true&&typeof c.confirm!=='boolean'))fail('请先核对回执费用及可选项目')
  return {...base,rid,receiptRevision:fingerprint(r),body:costs,review:{...base.review,receiptId:rid,forwarderId:r.forwarderId,carrierName:r.carrierName,etd:r.etd,expiryTime:r.expiryTime,costs}}
 }
 if(a.action!=='submit')fail('请核对操作')
 const key=id(a.id),row=await detail(env,key)
 if(!draft(row)||String(row.id)!==key||!row.orderNumber||row.orderNumber!==a.number)fail('请重新查询，当前订舱单号或草稿状态已变化')
 const contact=Array.isArray(row.forwarders)?row.forwarders[0]:null
 const receiver=String(row.forwarderId??contact?.forwarderId??"")
 if(!singleRecipient(row)||!receiver)fail('请核对货代、主邮箱、抄送及附件，仅支持单一邮件货代且信息完整的既有附件')
 const f=await forwarder(env,receiver)
 const expectedAddr=row.emailToForwarder||contact?.email,expectedName=row.forwarderName||contact?.forwarderName
 if(f.emailToForwarder!==expectedAddr||f.forwarderName!==expectedName)fail('请核对货代最新邮箱和名称')
 return {action:a.action,key,review:{...describe(row),forwarderName:f.forwarderName,emailToForwarder:f.emailToForwarder,emailCc:row.emailCc||(contact?.ccEmails||''),files:(row.attachments||[]).map(f=>({name:f.fileName,size:f.fileSize,id:f.id}))},revision:fingerprint(row)}
}
async function post(env,operation){
 const create=operation.action==='create'
 const path=create?'create':operation.key+'/'+(operation.action==='accept'?'confirm/'+operation.rid:operation.action)
 // Serialize the already validated int64 as a JSON number without JS rounding.
 const body=create?JSON.stringify(operation.body).replace(/"forwarderId":"(\d+)"/,'"forwarderId":$1'):operation.body?JSON.stringify(operation.body):undefined
 const result=operation.action==='result'
 const route=result?'shipments/'+operation.shipment+'/booking-result':'booking-orders/'+path
 const r=await fetch('https://uat.jusda.cloud/api/ai-booking-collaboration/'+route,{
  method:result?'PUT':'POST',headers:{Authorization:'Bearer '+tokenOf(env),clientId:'jus_go','Content-Type':'application/json','Accept-Language':'zh-CN',Accept:'application/json'},
  redirect:'error',body,signal:AbortSignal.timeout(25000)})
 if(r.status===401)return {error:'UAT 未接受当前 JusGO 授权，请重新连接。'}
 if(r.status===403)return {error:'UAT 拒绝当前 JusGO 账户的订舱写入，请核对组织及操作权限。'}
 if([400,404,405,422].includes(r.status))return {error:'UAT 未接受请求，HTTP '+r.status+'。请检查授权、接口版本和业务字段。'}
 if(!r.ok)throw Error()
 const o=JSON.parse((await r.text()).replace(/("data"\s*:\s*)(\d{16,})(?=\s*[,}])/,'$1"$2"'))
 if(o.success===false&&['403','FORBIDDEN','ACCESS_DENIED'].includes(String(o.errorCode)))return {error:'UAT 拒绝当前 JusGO 账户的订舱写入，请核对组织及操作权限。'}
 if(o.success===false)return {error:'UAT 未接受本次操作，请核对货主、货代及订舱字段。'}
 if(o.success!==true)throw Error()
 return {key:create||operation.action==='rebook'?id(o.data):operation.key}
}
// Local UAT panel only. An explicit host restriction always wins.
// This is eligibility to request a write, never evidence of a JusGO grant.
export function panelPolicy(config,flag=process.env.JUSGO_BOOKING_ALLOW_WRITE){
 if(flag!==undefined&&flag!=='1')return 'blocked'
 return tokenOf(config)?'confirm':'connect'
}
export function bookingActions({getConfig,ledger,allowed=()=>panelPolicy(getConfig())==='confirm',now=Date.now}){
 const pending=new Map(),attempts=new Map()
 function identity(env){return fingerprint(tokenOf(env)||'')}
 function reset(){pending.clear()}
 async function run(name,a={}){
  const env=getConfig(),owner=identity(env)
  if(!tokenOf(env))fail('未配置 JusGO 授权')
  for(const [key,v] of pending)if(v.expires<=now())pending.delete(key)
  if(name==='host_booking_review'){
   const op=await prepare(env,a)
   if(identity(getConfig())!==owner)fail('请在当前授权下重新核对')
   const ticket=randomUUID(),enabled=allowed()
   if(enabled){
    if(pending.size>=50)pending.delete(pending.keys().next().value)
    pending.set(ticket,{owner,op,input:structuredClone(a),expires:now()+300000})
   }
   return {enabled,action:op.action,review:op.review,...enabled&&{ticket}}
  }
  if(name!=='host_booking_commit'||a.confirm!==true||!allowed())fail('请先取得 DSH 写入授权并逐票确认')
  const item=pending.get(a.ticket)
  if(!item||item.owner!==owner||a.action!==item.op.action)fail('请重新核对当前草稿，确认已过期或使用过')
  pending.delete(a.ticket)
  const op=item.op,create=op.action==='create'
  const lock=fingerprint([owner,op.action,create?op.body:op.action==='result'?[op.key,op.shipment,op.body]:op.key])
  if(attempts.has(lock))fail('请先查单，当前操作已发起，禁止重复提交')
  attempts.set(lock,'checking')
  try{
   const current=await prepare(env,item.input)
   if(fingerprint(current)!==fingerprint(op)||owner!==identity(getConfig())||now()>=item.expires||!allowed())fail('请重新核对，授权、收件人、同航线记录或草稿状态已变化')
  }catch(e){attempts.delete(lock);throw e}
  // Reserve atomically before crossing the network. An ambiguous POST must not replay after restart.
  const db=ledger?.()
  if(db){
   db.prepare('CREATE TABLE IF NOT EXISTS booking_write_guard (signature TEXT PRIMARY KEY, started INTEGER, outcome TEXT)').run()
   const claim=db.prepare("INSERT OR IGNORE INTO booking_write_guard VALUES(?,?,'unknown')").bind(lock,now()).run()
   if(claim.meta.changes!==1){
    attempts.delete(lock)
    fail('本机已有相同操作记录，禁止重复写入，请查单并核对操作日志')
   }
  }
  attempts.set(lock,'attempted')
  const response=await post(env,op).catch(()=>null)
  if(response?.error){db?.prepare('DELETE FROM booking_write_guard WHERE signature=?').bind(lock).run();attempts.delete(lock);fail(response.error)}
  if(op.action==='result'){
   const verified=!!response&&await verifyResult(env,op).catch(()=>false)
   if(owner!==identity(getConfig()))fail('请在原账户核实订舱结果')
   if(db&&verified)db.prepare("UPDATE booking_write_guard SET outcome='verified' WHERE signature=?").bind(lock).run()
   return {action:op.action,verified,id:op.key,number:op.review.orderNumber,message:verified?'订舱结果已补录，订舱单和运单双向回查一致':'订舱结果待核实，请勿重复补录'}
  }
  const key=response?.key||(op.action==='rebook'?undefined:op.key)
  const row=key?await detail(env,key).catch(()=>null):null
  if(['accept','cancel','rebook'].includes(op.action)){
   if(owner!==identity(getConfig()))fail('请在原账户查单，不要重复操作')
   const copy=op.action==='rebook'
   const same=!!response&&String(row?.id)===key&&!!row.orderNumber&&(copy?key!==op.key&&row.orderNumber!==op.review.orderNumber:row.orderNumber===op.review.orderNumber)
   const verified=same&&(copy?draft(row):op.action==='cancel'?['CANCELLED','CANCELED'].includes(row.status):String(row.confirmedReceiptId)===op.rid&&String(row.forwarderId)===String(op.review.forwarderId))
   if(db&&verified)db.prepare("UPDATE booking_write_guard SET outcome='verified' WHERE signature=?").bind(lock).run()
   return {action:op.action,verified,id:key,number:same?row.orderNumber:undefined,status:same?row.status:undefined,message:verified?({accept:'已查回确认回执，放舱结果另行核对',cancel:'已查回取消状态',rebook:'已查回新的订舱草稿，尚未提交'})[op.action]:'结果待核实，请查单及操作日志，勿重复操作'}
  }
  const verified=!!response&&String(row?.id)===key&&!!row?.orderNumber&&(create?
   draft(row)&&['shipperName','portOfLoading','portOfDischarge'].every(k=>op.body[k]===row[k]):
   op.review.orderNumber===row.orderNumber&&!!row.status&&row.status!=='DRAFT'&&row.subStatus!=='DRAFT'&&!/FAIL|CANCEL|REJECT|CLOSED|EXCEPTION/.test(row.status))
  if(db&&verified)db.prepare("UPDATE booking_write_guard SET outcome='verified' WHERE signature=?").bind(lock).run()
  if(owner!==identity(getConfig()))fail('授权已变化，请在原账户中查单，勿重复操作')
  return {action:op.action,verified,id:key,number:String(row?.id)===key?row?.orderNumber:undefined,status:row?.status,
   message:verified?(create?'已创建草稿，尚未提交':'提交请求已成功，已回查到状态变化。邮件送达及放舱待核实'):'执行结果待核实，请查看订舱单和操作日志，勿重复操作'}
 }
 return {run,reset}
}
