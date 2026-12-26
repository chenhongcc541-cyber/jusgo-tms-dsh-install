// Read-only diagnostics; only bounded counts/statuses are returned, never business records.
const okPort=x=>typeof x==='string'&&/^[A-Z]{2}[A-Z0-9]{3}$/.test(x)
const number=x=>typeof x==='string'&&x.length>0&&x.length<=100
export async function verify(run,{version,platform=process.platform,now=new Date(),signal}={}){
 const checks=[]
 signal?.throwIfAborted()
 async function probe(name,tool,args,matcher){
  const started=Date.now()
  try{
   const out=await run(tool,args)
   if(!Array.isArray(out?.rows))throw Error()
   const matched=matcher?out.rows.some(matcher):out.rows.length>0
   checks.push({name,status:matched?'pass':'blocked',reason:matched?'已返回匹配记录':'接口已响应，当前条件缺少可核实记录',count:out.rows.length,elapsedMs:Date.now()-started})
   return out.rows
  }catch{
   checks.push({name,status:'fail',reason:'查询未成功，请核对当前业务授权及网络',elapsedMs:Date.now()-started})
   return []
  }
 }
 const [orders,tracks]=await Promise.all([probe('海运履约 · 列表','tms_4pl',{}),probe('在途追踪 · 列表','tms_sky',{})])
 signal?.throwIfAborted()
 const coded=orders.filter(r=>r.currentMilestoneCode)
 const named=coded.filter(r=>r.nodeSource==='dictionary'&&r.milestoneName)
 checks.push({name:'海运节点字典',status:!coded.length?'blocked':named.length===coded.length?'pass':coded.some(r=>r.nodeSource==='fetchFailed')?'fail':'blocked',reason:coded.length?'当前页字典命中 '+named.length+' / '+coded.length+'，明细补充 '+coded.filter(r=>r.nodeSource==='detail').length:'无可核对编码'})
 const order=orders.find(r=>number(r.shipmentNo))
 const track=tracks.find(r=>number(r.masterBillNo))
 const route=[...tracks,...orders].map(r=>[r.polFiveCode||r.originStandardCode,r.podFiveCode||r.destinationStandardCode]).find(([a,b])=>okPort(a)&&okPort(b)&&a!==b)
 const jobs=[]
 if(order)jobs.push(probe('海运履约 · 精确单号','tms_4pl',{number:order.shipmentNo},r=>r.shipmentNo===order.shipmentNo))
 else checks.push({name:'海运履约 · 精确单号',status:'blocked',reason:'缺少可核实运单'})
 if(track)jobs.push(probe('在途追踪 · 精确单号','tms_sky',{number:track.masterBillNo,kind:'MASTER_BILL'},r=>r.masterBillNo===track.masterBillNo))
 else checks.push({name:'在途追踪 · 精确单号',status:'blocked',reason:'缺少可核实主提单'})
 if(route)jobs.push(probe('船期比选 · 当前业务航线','tms_schedule',{pol:route[0],pod:route[1],etd:new Date(now.getTime()+28800000).toISOString().slice(0,10),mode:'all'}))
 else checks.push({name:'船期比选 · 当前业务航线',status:'blocked',reason:'缺少有效港口条件'})
 const link=orders.find(r=>number(r.masterBill))
 if(link)jobs.push(probe('跨来源 · 主提单候选','tms_sky',{kind:'MASTER_BILL',number:link.masterBill},r=>r.masterBillNo===link.masterBill))
 else checks.push({name:'跨来源 · 主提单候选',status:'blocked',reason:'已加载运单缺少主提单号'})
 await Promise.all(jobs)
 signal?.throwIfAborted()
 checks.push({name:'跨来源同票同租户',status:'blocked',reason:'当前接口未提供充分租户及关联证据'},{name:'空运分批',status:'blocked',reason:'真实接口契约未核实'},{name:'进口放行',status:'blocked',reason:'真实接口契约未核实'})
 return {version,platform,checkedAt:now.toISOString(),checks,scope:'只读接口诊断，不包含界面或完整业务验收',overall:'blocked'}
}
