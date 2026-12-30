// No synthetic quotes or invented performance metrics.
export const stop=m=>{throw Error('请核对 · '+m)}
export const id=v=>{if(!/^[1-9]\d{0,18}$/.test(String(v))||typeof v==='number'&&!Number.isSafeInteger(v)||BigInt(v)>9223372036854775807n)stop('单据或货代 ID 无效');return String(v)}
export function ms(x){
 if(x==null||x==='')return NaN
 if(/^\d{10}$/.test(x))return Number(x)*1000
 if(/^\d{13}$/.test(x))return Number(x)
 if(typeof x!=='string'||!/^\d{4}-\d\d-\d\d/.test(x))return NaN
 return Date.parse(x.length===10?x+'T00:00:00+08:00':x.replace(' ','T')+(/(Z|[+-]\d\d:?\d\d)$/i.test(x)?'':'+08:00'))
}
const iso=x=>Number.isFinite(ms(x))?new Date(ms(x)).toISOString():null
export function convert(p,extra={}){
 if(p.status!=='CONFIRMED'||!p.planNo)stop('仅可转换已确认且有单号的运输计划')
 const sea=(p.segments||[]).filter(s=>(s.transportModeCode||p.transportModeCode)==='TPM_SEA')
 if(sea.length!==1)stop('需要且仅支持一个明确的海运段，多海运段请拆分处理')
 const s=sea[0],items=p.items||[],mode=s.serviceModeCode||p.serviceModeCode
 if(!extra||typeof extra!=='object'||Array.isArray(extra))stop('补充字段必须为 JSON 对象')
 const pending=[],skipKeys=Object.keys(extra).filter(k=>!['shipperName','consigneeName','cargoType','cargoReadyDate','totalPackages','totalGrossWeight','totalVolume','cargoDescription','tradeTerms','serviceMode','containers'].includes(k))
 if(skipKeys.length)stop('不可修改来源、航线或系统字段 '+skipKeys.join(','))
 const d={sourceType:'MANUAL',sourceIdentifier:'4PL/UAT/'+id(p.id),sourceOrderNo:p.planNo,transportMode:'SEA',
  serviceMode:({SEL_P2P:'PORT_TO_PORT',SEL_D2D:'DOOR_TO_DOOR',SEL_D2P:'DOOR_TO_PORT',SEL_P2D:'PORT_TO_DOOR'})[mode],
  portOfLoading:s.polCode,portOfDischarge:s.podCode,tradeTerms:(s.incotermCode||p.incotermCode||'').replace(/^INT_/,''),etd:iso(s.plannedDepartureTime??p.plannedDepartureTime),eta:iso(s.plannedArrivalTime??p.plannedArrivalTime),
  cargoType:p.cargoTypeName||p.cargoTypeCode,cargoDescription:items.map(i=>[i.cargoName||i.cargoCode||'需求行 '+(i.sourceDemandItemId||''),i.quantity,i.unitName||i.unitCode].filter(Boolean).join(' ')).join('、'),
  remark:'来源 4PL 运输计划 '+p.planNo+' / 海运段 '+(s.segmentSeq||1)}
 for(const k of ['shipper','consignee']){
  const a=s[k+'Address']||{}
  d[k+'Name']=s[k+'CustomerCompanyName']||a.companyName
  if(a.addressDetail)d[k+'Address']=Object.fromEntries(['companyName','countryCode','provinceCode','city','addressDetail','email'].filter(n=>a[n]).map(n=>[n,a[n]]))
 }
 if(s.containers?.length)d.containers=s.containers.map(c=>({containerTypeCode:c.containerSizeCode,containerCategory:c.containerCategoryCode,quantity:c.containerQty}))
 if(p.totalPackages>0)d.totalPackages=p.totalPackages
 if(p.totalGrossWeight>0)d.totalGrossWeight=p.totalGrossWeight
 Object.assign(d,extra)
 for(const [k,v] of Object.entries({shipperName:'发货方名称',consigneeName:'收货方名称',cargoType:'货物类型',cargoDescription:'货物明细',serviceMode:'服务方式',tradeTerms:'贸易术语',etd:'计划发运时间',eta:'计划到达时间'}))if(!String(d[k]??'').trim())pending.push(v)
 if(!items.length||items.some(x=>!(Number(x.quantity)>0)))pending.push('来源计划货物行及数量')
 if(![s.polCode,s.podCode].every(v=>/^[A-Z]{2}[A-Z0-9]{3}$/.test(v))||s.polCode===s.podCode)pending.push('有效的起运港和目的港')
 if(ms(d.eta)<=ms(d.etd))pending.push('到达时间须晚于发运时间')
 if(d.cargoReadyDate&&(!iso(d.cargoReadyDate)||ms(d.cargoReadyDate)>ms(d.etd)))pending.push('货好时间不晚于发运时间')
 if(d.containers!=null&&(!Array.isArray(d.containers)||d.containers.some(c=>!c?.containerTypeCode||!Number.isInteger(c.quantity)||c.quantity<=0)))pending.push('箱型及箱量')
 if(s.containerModeCode==='CTM_FCL'&&!d.containers?.length)pending.push('整箱计划缺少箱型及箱量')
 for(const k of ['totalGrossWeight','totalPackages','totalVolume'])if(k in d&&!(d[k]>0))pending.push(k+' 必须为正数')
 return {body:JSON.parse(JSON.stringify(d)),pending,sourceLines:items.map(i=>({line:i.sourceDemandItemId,name:i.cargoName,quantity:i.quantity,unit:i.unitCode})),providerCode:s.lspCode}
}
const pos=x=>typeof x!=='boolean'&&x!=null&&String(x).trim()!==''&&Number.isFinite(+x)&&+x>0
export function recommend(order,groups,{strategy='balanced',deadline='',stats=[],estimate=false}={},now=Date.now()){
 if(!Array.isArray(stats)||!['balanced','price','speed'].includes(strategy))stop('评分输入不正确')
 const due=deadline?ms(deadline):Infinity
 if(!due||Number.isNaN(due))stop('请提供有效的交期')
 const ranked=[],excluded=[],seen=new Set(),matched=new Map()
 for(const f of order.forwarders||[])if(f.forwarderName&&f.forwarderId){const ids=matched.get(f.forwarderName)||new Set();ids.add(String(f.forwarderId));matched.set(f.forwarderName,ids)}
 for(const g of groups)for(const q of g.quotes||[]){
  const name=g.acceptForwarderName||g.forwarderName||q.forwarderName
  const fid=q.forwarderId||g.forwarderId||(matched.get(name)?.size===1?[...matched.get(name)][0]:null)
  const omit=reason=>excluded.push({forwarder:name||'未识别',quoteId:q.id,reason})
  if(!name||matched.get(name)?.size>1&&!fid){omit('货代身份不明确');continue}
  if(!g.requirementId||String(q.requirementId)!==String(g.requirementId)||!q.id){omit('缺少可核实的报价与需求关联');continue}
  if(!['ACCEPTED','SUBMITTED'].includes(q.status)||(!(estimate&&!q.expiryTime)&&!(ms(q.expiryTime)>now))){omit('报价状态无效、过期或有效期缺失');continue}
  if(!order.portOfLoading||!order.portOfDischarge||order.portOfLoading!==q.portOfLoading||order.portOfDischarge!==q.portOfDischarge){omit('航线不一致或不完整');continue}
  const dep=ms(q.etd),arr=dep+Number(q.transitDays)*86400000
  if(!(dep>=now)||!pos(q.transitDays)||!Number.isFinite(arr)||Math.abs(q.transitDays)>1000){omit('船期已过或航程不明确');continue}
  if(dep<ms(order.cargoReadyDate)||ms(q.cutOffTime)<=now||ms(q.cutOffTime)<ms(order.cargoReadyDate)||arr>due){omit('不满足货好时间、截港时间或交期');continue}
  if(!Array.isArray(q.costDetails)){omit('费用明细缺失');continue}
  const costs=q.costDetails.filter(c=>c.isOptional!==true||c.confirm===true)
  const codes=[...new Set(costs.map(c=>c.currency?.trim().toUpperCase()))]
  if(codes.length!==1||!/^([A-Z]{3})$/.test(codes[0]||'')){omit('跨币种或币种缺失，未折算');continue}
  if(costs.some(c=>!pos(c.billingQuantity)||c.unitPrice==null||!/^\d+(\.\d+)?$/.test(String(c.unitPrice))||!c.billingUnit)){omit('单价、计价单位或计费数量不明确');continue}
  const total=Math.round(costs.reduce((n,c)=>n+Number(c.unitPrice)*Number(c.billingQuantity),0)*100)/100
  if(!pos(total)){omit('无有效费用');continue}
  if(!estimate&&order.containers?.length){
   const qtyByType=new Map()
   for(const c of order.containers){
    const k=String(c.containerTypeCode||c.containerType||'').trim().toUpperCase()
    if(k&&pos(c.quantity))qtyByType.set(k,(qtyByType.get(k)||0)+Number(c.quantity))
   }
   const perBox=costs.filter(c=>/^(柜|箱|按柜|按箱|PER_CONTAINER|CONTAINER|CTR|CNTR)$/i.test(String(c.billingUnit)))
   if(perBox.length&&(!qtyByType.size||perBox.some(c=>{
    const type=String(c.containerType||'').trim().toUpperCase()
    const qty=type?qtyByType.get(type):[...qtyByType.values()].reduce((a,b)=>a+b,0)
    return !qty||Number(c.billingQuantity)!==qty
   }))){omit('计费箱型或数量与订舱委托不一致，需确认是否已报总价');continue}
  }
  const key=String(q.id)
  if(seen.has(key))continue
  seen.add(key)
  const h=stats.find(x=>x&&fid&&String(x.forwarderId)===String(fid)&&x.pol===order.portOfLoading&&x.pod===order.portOfDischarge&&Number.isInteger(x.samples)&&x.samples>=5&&Number.isInteger(x.onTime)&&x.onTime>=0&&x.onTime<=x.samples)
  const terms=[q.polServiceType||'未标起运服务',q.podServiceType||'未标到达服务'].join('/')
  ranked.push({forwarder:name,forwarderId:fid?String(fid):null,quoteId:key,carrier:q.carrierName,etd:iso(q.etd),eta:new Date(arr).toISOString(),transitDays:+q.transitDays,direct:q.isDirect,expiry:iso(q.expiryTime),total,currency:codes[0],terms,feeCount:costs.length,onTime:h?h.onTime/h.samples:null,samples:h?.samples||0})
 }
 const pools=[]
 for(const key of new Set(ranked.map(r=>r.currency+' · '+r.terms))){
  const rows=ranked.filter(r=>r.currency+' · '+r.terms===key),min=Math.min(...rows.map(r=>r.total)),fast=Math.min(...rows.map(r=>ms(r.eta)-now))
  const perf=rows.every(r=>r.onTime!==null)?0.2:0
  const price=({price:.8,speed:.2,balanced:.6})[strategy]
  const weights={price:Math.round(100*price*(1-perf)),arrival:Math.round(100*(1-price)*(1-perf)),onTime:perf*100}
  for(const r of rows){
   r.score=Number((weights.price*min/r.total+weights.arrival*fast/(ms(r.eta)-now)+weights.onTime*(r.onTime||0)).toFixed(2))
   r.reason=[r.total===min?'组内最低价':'比最低价高 '+(r.total-min).toFixed(2)+' '+r.currency,ms(r.eta)-now===fast?'组内最早到达':'晚 '+((ms(r.eta)-now-fast)/86400000).toFixed(1)+' 天',perf?'准时率 '+(100*r.onTime).toFixed(1)+'%':'未计历史表现'].join(' · ')
  }
  rows.sort((a,b)=>b.score-a.score||a.total-b.total||ms(a.eta)-ms(b.eta))
  pools.push({group:key,weights,rows})
 }
 return {pools,excluded,strategy,notice:'同一订舱单按币种、两端服务类型分组。已知必选及已确认可选费用按单价乘计费量汇总，预计到达按开船时间加航程计算。请核对费用范围、箱量与舱位，未自动选定货代。'}
}
