// Same rules as the embedded panel. Regression tests compare the two copies.
const ship=r=>String(r.isTransit)==='0'?'直达':String(r.isTransit)==='1'?'中转':'运输方式未提供'
function nodeName(x){
 const s=String(x||'').trim()
 return /^(?:未知|待确认|暂无节点|暂无轨迹|节点待核实|证据不足|未见异常|[-—]|[A-Z_0-9]+)$/.test(s)?'':s
}
function returned(b){
 const s=String(b.milestoneName||b.eventDesc||'').trim()
 return /^(?:已)?还空(?:箱|柜)?(?:完成|成功)?$|^empty (?:container )?returned$/i.test(s)
}
const returnedCount=r=>(r.boxes||[]).filter(returned).length
const boxName=b=>returned(b)?'已还空':nodeName(b.milestoneName)
function boxProgress(r){
 const boxes=r.boxes||[],n=returnedCount(r)
 if(!boxes.length)return ''
 if(n===boxes.length)return '已还空'
 if(n)return n+'/'+boxes.length+' 箱已还空'
 const known=boxes.filter(boxName)
 if(!known.length)return ''
 if(known.length===boxes.length&&new Set(known.map(boxName)).size===1)return boxName(known[0])
 const dated=known.map(b=>({name:boxName(b),time:typeof b.time==='number'?b.time:typeof b.time==='string'?Date.parse(b.time):NaN})).sort((a,b)=>b.time-a.time)
 if(dated.every(x=>Number.isFinite(x.time))&&new Set(dated.filter(x=>x.time===dated[0].time).map(x=>x.name)).size===1)return '最新箱动态 · '+dated[0].name
 return known.length<boxes.length?known.length+'/'+boxes.length+' 箱有动态':'各箱进度不同'
}
function assessment(r){
 const boxes=r.boxes||[],n=returnedCount(r),node=nodeName(r.milestoneName)
 const alert=s=>/延误|超期|异常|滞留|甩柜/.test(s.replace(/(?:未发生|没有|无|未见|暂无)(?:延误|超期|异常|滞留|甩柜)/g,''))
 const resolved=s=>/^(?:运输|离港|到港|起运港|目的港|航班)*(?:异常|延误|滞留)?(?:已解除|已恢复|已消除)$/.test(s)
 const boxAlert=boxes.some(b=>alert(boxName(b))&&!resolved(boxName(b)))
 const issue=alert(node)||boxAlert
 if(resolved(node)&&!boxAlert)return {label:'已恢复',reason:'最新节点显示已恢复。'}
 if(resolved(node)&&boxAlert||issue&&n>0&&(n<boxes.length||boxAlert))return {label:'证据冲突',reason:'主单与箱级进度存在差异，请逐箱查看。',review:true}
 if(issue&&n&&n===boxes.length)return {label:'历史预警',reason:'历史预警 · '+node+'。所有已返回的箱记录均已还空，原预警是否解除请以业务回执为准。'}
 if(issue)return {label:'当前异常',reason:boxAlert?'箱级记录存在异常，请查看对应箱号。':'最新节点显示异常，请核对交付影响。',review:true}
 if(!node&&!boxProgress(r))return {label:'证据不足',reason:r.currentMilestoneCode?'有节点记录，暂未取得中文名称。':'暂无轨迹。'}
 return {label:'未见异常',reason:''}
}
const risk=r=>!!assessment(r).review
const historical=r=>assessment(r).label==='历史预警'
function visibleStatus(r){
 if(r.vessel&&!r.masterBillNo&&!r.shipmentNo)return ship(r)
 const boxes=boxProgress(r),node=nodeName(r.milestoneName),a=assessment(r)
 if(a.label==='证据冲突')return '节点存在差异'
 if(a.label==='已恢复')return '已恢复'
 if(a.label==='当前异常')return (r.boxes||[]).some(b=>assessment({milestoneName:boxName(b)}).review)?'箱级异常':node
 if(boxes==='已还空'||returned({milestoneName:node})&&!boxes)return '已还空'
 if(returnedCount(r)>0)return boxes
 if(!node&&!boxes&&r.traceUpdateTime){
  const t=new Date(r.traceUpdateTime)
  if(Number.isFinite(t.getTime()))return '轨迹更新 · '+t.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
 }
 return node||boxes||(r.currentMilestoneCode?'节点名称未返回':'暂无轨迹')
}
const statusClass=r=>risk(r)?'':/^(已还空|已恢复|已签收|已送达)$/.test(visibleStatus(r))?'ok':'neutral'

export function modelFacts(data){
 if(!Array.isArray(data?.rows))return data
 return {...data,rows:data.rows.map(r=>{
  if(r.vessel&&!r.shipmentNo&&!r.masterBillNo)return r
  const {currentMilestoneCode,logisticsOrderStatusCode,nodeSource,milestoneName,boxes,...other}=r
  return {...other,progress:visibleStatus(r),currentWarning:risk(r),historyNote:historical(r)?assessment(r).reason:undefined,
   boxes:(boxes||[]).map(({milestoneCode,...box})=>({...box,milestoneName:boxName(box)||undefined}))}
 })}
}

