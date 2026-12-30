import {convert,recommend,id,ms,stop} from './intelligence.mjs'
const str={type:'string',maxLength:128},options={type:'string',maxLength:16000}
const spec=(label,properties,required=[])=>[label,{type:'object',properties,required,additionalProperties:false}]
export const flowSpecs={
 tms_recommend:spec('用已确认计划planId按4PL即时估价推荐，或用JusGO订舱单号number比较货代有效报价。deadline为最晚到达ISO时间。可用history传同航线履约数据JSON数组，含forwarderId,pol,pod,samples,onTime。',{planId:str,number:str,strategy:{type:'string',enum:['balanced','price','speed']},deadline:str,history:options}),
tms_convert:spec("计划转订舱预览",{planId:str},["planId"]),
}
const j=(s,f)=>{if(!s)return f;try{return JSON.parse(s)}catch{stop('JSON 格式不正确')}}
async function readAll(call,operation,input){
 const rows=[]
 for(let page=0;page<30;page++){
  const r=await call('tms_booking',{operation,input:JSON.stringify(input),page})
  rows.push(...r.rows)
  if(page+1>=(r.pages??1)){
   if(r.total>rows.length)stop('结果不完整，请缩小查询范围')
   return rows
  }
 }
 stop('查询结果过多，请缩小范围')
}
async function offers(a,call){
 const rows=(await readAll(call,'searchBookingOrders',{body:{orderNumber:a.number}})).filter(o=>o.orderNumber===a.number)
 if(rows.length!==1)stop('请提供唯一、完整的订舱单号')
 const order=(await readAll(call,'getBookingOrder_1',{path:{id:id(rows[0].id)}}))[0]
 if(order?.orderNumber!==a.number||String(order.id)!==String(rows[0].id))stop('订舱单明细与输入不符')
 const groups=await readAll(call,'bookingOrderRequirements',{query:{bookingOrderNo:a.number}})
 if(groups.some(g=>g.bookingOrderNo&&g.bookingOrderNo!==a.number))stop('报价归属不符')
 return {orderNumber:a.number,...recommend(order,groups,{...a,stats:j(a.history,[])})}
}
export async function flow(name,a,env,user,call){
 if(name==='tms_recommend'){if(!!a.number===!!a.planId)stop('请输入计划 ID 或订舱单号，二选一');return a.planId?earlyOffers(a,call):offers(a,call)}
 const pid=id(a.planId),p=(await call('tms_plan',{operation:'plan-detail',id:pid})).detail
 const draft=convert(p)
 return {stage:'仅预览，未提交',planNo:p.planNo,sourceLines:draft.sourceLines,notice:draft.pending.join('、')}
}
// 4PL estimate for a single confirmed ocean leg, before the first JusGO inquiry.
async function earlyOffers(a,call){
 const pid=id(a.planId),p=(await call('tms_plan',{operation:'plan-detail',id:pid})).detail
 if(String(p.id)!==pid)stop('来源计划不符')
 const d=convert(p),b=d.body
 const s=p.segments.find(x=>(x.transportModeCode||p.transportModeCode)==='TPM_SEA')
 function region(x){
  const r={}
  for(const key of ['countryCode','provinceCode','cityCode'])if(x?.[key])r[key]=x[key]
  if(!r.countryCode||!r.cityCode)stop('来源计划缺少起讫地国家或城市编码，请先补齐')
  return r
 }
 if(!(ms(b.etd)>Date.now())||!b.portOfLoading||!b.portOfDischarge)stop('起讫港或发运时间无效')
 const input={transportModeCode:'TPM_SEA',serviceModeCode:s.serviceModeCode||p.serviceModeCode,cargoTypeCode:p.cargoTypeCode,origin:region(s.shipperAddress),destination:region(s.consigneeAddress),etd:ms(b.etd),pol:b.portOfLoading,pod:b.portOfDischarge,incotermCode:s.incotermCode||p.incotermCode,containerModeCode:s.containerModeCode,containers:s.containers,volume:p.totalVolume,chargeWeight:p.chargeWeight}
 if(!input.containers?.length&&!input.volume&&!input.chargeWeight)stop('缺少箱量、体积或计费重量，无法估价')
 const {rows}=await call('tms_plan',{operation:'quote',input:JSON.stringify(input)})
 const pre=[],groups=[],now=Date.now()
 for(const r of rows){
  const snap=r.selectedEstimate,charges=snap?.estimateGroups,code=r.lspCode,quoteId=r.estimateSourceId
  if(!code||!quoteId||!r.estimateNo||charges?.length!==1||!charges[0].chargeItems?.length||!(Number(r.maxTransitTime)>0)||!Number.isInteger(+r.maxTransitTime)||r.transportMode&&r.transportMode!=='TPM_SEA'){
   pre.push({quoteId,forwarder:r.lspName||code||'未识别',reason:'服务商、有效估价、唯一费用组或最长航程缺失'});continue
  }
  const q={id:quoteId,requirementId:pid,portOfLoading:b.portOfLoading,portOfDischarge:b.portOfDischarge,etd:b.etd,transitDays:+r.maxTransitTime,expiryTime:r.expiryTime,polServiceType:input.serviceModeCode,podServiceType:charges[0].estimateGroup||'估价',status:'SUBMITTED',costDetails:charges[0].chargeItems.map(c=>({currency:c.currencyCode,unitPrice:c.totalAmountIncludeTax,billingUnit:'已汇总',billingQuantity:1}))}
  groups.push({forwarderName:r.lspName||code,forwarderId:code,requirementId:pid,quotes:[q]})
 }
 const report=recommend(b,groups,{...a,stats:j(a.history,[]),deadline:a.deadline||b.eta,estimate:true},now)
 report.excluded.push(...pre)
 for(const pool of report.pools)for(const row of pool.rows){row.providerCode=row.forwarderId;delete row.forwarderId}
 return {...report,planId:pid,planNo:p.planNo,notice:'4PL 即时估价按含税总额、最长运输天数和计划交期筛选。若无有效期，仅供本次参考。服务商编码与 JusGO 货代 ID 须分开核对。'}
}
