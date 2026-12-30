export const operations={"searchBookingOrders": ["POST", "ai-booking-collaboration/booking-orders/search", false, [["page", "query", false], ["size", "query", false], ["sort", "query", false]], true, "查询订舱单列表"], "getBookingOrder_1": ["GET", "ai-booking-collaboration/booking-orders/{id}", false, [["id", "path", true]], false, "查询订舱单详情"], "bookingOrderRequirements": ["GET", "ai-booking-collaboration/booking-inquiry/booking-order-requirements", false, [["bookingOrderNo", "query", true]], false, "委托方按来源单号只读查看货代侧关联需求摘要"], "bookingOrderLogs": ["GET", "ai-booking-collaboration/operation-logs", false, [["bizId", "query", true], ["page", "query", false], ["size", "query", false], ["sort", "query", false]], false, "分页查询订舱单操作日志"]}
const fail=m=>{throw new Error(m)},pick=(o,ks)=>Object.fromEntries(ks.split(' ').filter(k=>['number','string'].includes(typeof o?.[k])).map(k=>[k,o[k]]))
export async function booking(a,env){
 const op=a.operation||'searchBookingOrders'
 if(!Object.hasOwn(operations,op))fail('未知订舱操作')
 const [method,path,write,params,hasBody,title]=operations[op]
 let input
 try{input=JSON.parse(a.input||'{}')}catch{fail('请核对参数格式')}
 if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['path','query','body'].includes(k)))fail('请核对参数')
 let route=path,q=new URLSearchParams()
 for(const [key,loc,required] of params){
 let v=input[loc]?.[key]
 if(key==='size')v=10
 if(key==='page')v=a.page||0
 if(v==null||v===''){if(required)fail('请补充 '+key);continue}
 if(loc==='path'){
 if(key==='companyType'?v!=='FORWARDER':!/^\d{1,19}$/.test(String(v)))fail('请核对 '+key)
 route=route.replace('{'+key+'}',String(v))
 }else q.set(key,String(v))
 }
 if(op==='getBookingResult'&&q.has('shipmentId')===q.has('bookingOrderId'))fail('请提供一个运单或订舱单 ID')
 const body=hasBody?(input.body??{}):undefined
 if(op==='searchBookingOrders'&&a.number)body.orderNumber=a.number
 if(write)fail('只读')
 if(!(env.JUSGO_BOOKING_UAT_TOKEN||env.JUSGO_KEY||env.JUSLINK_KEY))fail('未配置 JusGO 授权')
 const r=await fetch('https://uat.jusda.cloud/api/'+route+(q.size?'?'+q:''),{method,redirect:'error',headers:{Authorization:'Bearer '+(env.JUSGO_BOOKING_UAT_TOKEN||env.JUSGO_KEY||env.JUSLINK_KEY),clientId:'jus_go','Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)}).catch(()=>fail('UAT 订舱连接失败'))
 if(!r.ok)fail('UAT HTTP '+r.status)
 const raw=await r.text()
 if(raw.length>8000000)fail('请缩小查询范围')
 const obj=JSON.parse(raw.replace(/("(?:id|\w+Id)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"'),(k,v)=>/password|secret|token|authorization|apiKey|rawMail|mailContent|htmlBody/i.test(k)?undefined:v)
 if(obj.success===false)fail('UAT 订舱业务失败 '+String(obj.errorCode||'').slice(0,50))
 let d=obj.success===true?obj.data:obj
 const items=Array.isArray(d?.content)?d.content:Array.isArray(d)?d:d==null?[]:[d]
 let rows=items.slice(0,Array.isArray(d)?1000:10)
 if(op==='searchBookingOrders')rows=rows.map(x=>pick(x,'id orderNumber status subStatus shipperName forwarderName portOfLoading portOfDischarge polName podName etd eta shipmentId vesselName voyageNumber quantity cargoType carrierName lastUpdateTime alertTitle alertLevel'))
 return {source:'JusGO UAT',title,page:a.page||0,total:d?.totalElements??items.length,pages:d?.totalPages??1,rows,queriedAt:new Date().toISOString()}
}