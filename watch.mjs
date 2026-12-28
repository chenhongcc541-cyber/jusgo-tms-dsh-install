// Machine-local, account-scoped watches. No mail or logistics writes.
import {booking} from './booking.mjs'
import {bookingToken} from './booking.mjs'
import {createHash,randomUUID} from 'node:crypto'
const H=3600000
const time=s=>typeof s==='number'&&s>1e12?s:typeof s==='string'&&/(Z|[+-]\d\d:\d\d)$/i.test(s)?Date.parse(s):NaN
const safe=s=>typeof s==='string'?s.slice(0,180):''
const orderId=x=>/^\d{1,19}$/.test(String(x))
const fail=message=>{throw Error(message)}
function change(w,key,level,label,active,now){
 const item=w.issues[key]
 if(active==null)return
 if(!active&&!item)return
 const issue=item||(w.issues[key]={id:randomUUID(),key,level,label,events:[],state:'closed'})
 if(active){
  if(issue.state==='open')return
  issue.state='open'
  issue.events.push({at:now,event:issue.events.length?'复发重开':'触发'})
  issue.unread=true;issue.notice=null
 }else if(issue.state==='open'){
  issue.state=level==='P3'?'closed':'review'
  issue.events.push({at:now,event:level==='P3'?'核实恢复后自动关闭':'已恢复，待货主确认'})
 }
}
export function evaluate(w,s,now){
 w.issues??={}
 const eta=time(s.eta),plan=time(w.baseline),due=time(w.due)
 if(!w.sent&&time(s.sent)<=now){w.sent=s.sent;w.sentSource='JusGO 货代记录与邮件线程'}
 const sent=time(w.sent),reply=time(s.reply)
 if(!Number.isFinite(plan)&&Number.isFinite(eta))w.baseline=s.eta
 change(w,'eta','P2','预计到港延误 ≥ 48 小时',Number.isFinite(plan+eta)?eta-plan>=48*H:null,now)
 if(Number.isFinite(due)){
  const done=s.timeline?.some(x=>x.status===w.node&&time(x.occurredTime)<=now)
  change(w,'node','P2',w.node+' 节点超时超过 24 小时',done?false:s.timelineComplete?now-due>24*H:null,now)
 }
 if(Number.isFinite(sent)){
  if(reply>=sent&&reply<=now)w.reply=s.reply
  const answered=time(w.reply)>=sent
  for(const n of [24,48]){
   const label=n===24?'首次跟进 · 核实邮件回复':'二次跟进 · 由货主决定是否更换供应商'
   change(w,'mail'+n,n===24?'P3':'P2',label,answered?false:s.inboxChecked?now-sent>=n*H:null,now)
  }
 }
 change(w,'failure','P1','订舱失败或拒绝，需货主决策',s.failure===true?true:s.confirmed?false:null,now)
 change(w,'pending','P3','回执待核实或需要补料',s.pending===true?true:s.confirmed||s.failure?false:null,now)
 w.snapshot=s;w.checked=now;w.next=now+4*H;w.error=''
 for(const n of [24,48])if(!w.reply&&sent+n*H>now)w.next=Math.min(w.next,sent+n*H)
 if(due+24*H>=now)w.next=Math.min(w.next,due+24*H+1000)
 return w
}
export function closeIssue(w,id,now){
 const issue=Object.values(w.issues).find(x=>x.id===id)
 if(!issue||issue.state!=='review'||w.error||w.next<=now)fail('请刷新并核实恢复证据')
 issue.state='closed';issue.unread=false;issue.events.push({event:'货主确认关闭本地异常',at:now})
}
export function mailEvidence(row,record,w,now=Date.now()){
 const matched=!!(record&&String(record.businessId)===w.id&&String(record.id)===String(row.mailAnalysisRecordId)&&row.emailToForwarder&&record.senderEmail?.toLowerCase()===row.emailToForwarder.toLowerCase())
 const party=(row.forwarders||[]).filter(x=>x.forwarderId&&String(x.forwarderId)===String(row.forwarderId)&&x.email&&x.email.toLowerCase()===row.emailToForwarder?.toLowerCase())
 const stamp=party.length===1?party[0].lastSendTime:null
 const unique=new Map()
 let conflict=!!record&&!matched||party.length>1
 const thread=matched&&Array.isArray(record.mailThread)?record.mailThread:[]
 for(const x of thread){
  if(!safe(x.messageId)||typeof x.received!=='boolean'||!Number.isFinite(time(x.mailTime))||time(x.mailTime)>now)continue
  const prior=unique.get(x.messageId)
  if(prior&&(prior.received!==x.received||time(prior.mailTime)!==time(x.mailTime)||String(prior.mailId)!==String(x.mailId)))conflict=true
  unique.set(x.messageId,x)
 }
 const messages=[...unique.values()].sort((a,b)=>time(a.mailTime)-time(b.mailTime))
 const sentMessages=messages.filter(x=>!x.received&&Math.abs(time(x.mailTime)-time(stamp))<60000)
 if(sentMessages.length>1||w.sent&&Number.isFinite(time(stamp))&&Math.abs(time(w.sent)-time(stamp))>=60000)conflict=true
 const sent=!conflict&&sentMessages.length===1?stamp:undefined
 const inbound=messages.filter(x=>x.received&&time(x.mailTime)>=time(w.sent||sent))
 const missing=new Set()
 if(matched){
  for(const f of record.extractedData||[]){
   const name=safe(f.fieldName)
   if(name&&(!safe(f.fieldValue).trim()||f.confidenceLevel==='LOW'))missing.add(name)
  }
  for(const field of ['货物名称','货物重量','体积','箱型','箱量','出货时间','起运港','目的港','件数','毛重','唛头']){
   if(safe(record.aiSummary).split(/[。；\n]/).some(x=>/(请补充|待补|缺少|缺失|请提供)/.test(x)&&x.includes(field)))missing.add(field)
  }
 }
 return {matched,conflict,sent,inbound,mail:{sourceTime:stamp||null,subject:matched?safe(record.mailSubject):'',sender:matched?safe(record.senderEmail):'',
  files:matched?(record.attachmentInfo||[]).map(f=>safe(f.fileName)).filter(Boolean).slice(0,30):[],
  messages:messages.slice(-40).map(x=>({id:safe(x.messageId),at:x.mailTime,received:x.received})),missing:[...missing].slice(0,30)}}
}

export async function snapshot(w,env){
 const read=(operation,input)=>booking({operation,input:JSON.stringify(input)},env)
 const row=(await read('getBookingOrder_1',{path:{id:w.id}})).rows[0]
 if(!row||String(row.id)!==w.id||row.orderNumber!==w.number)fail('请核对当前账户及订舱单')
 const [receipts,result,mail]=await Promise.all([
  read('listReceipts',{path:{bookingOrderId:w.id}}).catch(()=>null),
  read('getBookingResult',{query:{bookingOrderId:w.id}}).catch(()=>null),
  orderId(row.mailAnalysisRecordId)?read('detail',{path:{id:row.mailAnalysisRecordId}}).catch(()=>null):null
 ])
 const out=result?.rows?.[0]
 const linked=out&&row.confirmedReceiptId&&String(out.confirmedReceiptId)===String(row.confirmedReceiptId)&&['portOfLoading','portOfDischarge'].every(k=>!row[k]||out[k]===row[k])
 const same=receipts?.rows?.filter(r=>String(r.bookingOrderId)===w.id&&r.forwarderId!=null&&String(r.forwarderId)===String(row.forwarderId))||[]
 const record=mail?.rows?.[0]
 const evidence=mailEvidence(row,record,w)
 const {matched,inbound,sent}=evidence
 const replies=[...inbound.map(x=>x.mailTime),...same.map(x=>x.responseTime)].filter(x=>time(x)>=time(w.sent||sent)&&time(x)<=Date.now()).sort((a,b)=>time(a)-time(b))
 const status=safe(row.status)
 const sorted=same.filter(x=>Number.isFinite(time(x.responseTime))&&x.status!=='EXPIRED'&&!x.isExpired&&time(x.responseTime)<=Date.now()).sort((a,b)=>time(b.responseTime)-time(a.responseTime))
 const latest=sorted[0]
 const kind=latest?.receiptType
 const ambiguous=!!latest&&sorted.some(x=>x.responseTime===latest.responseTime&&x.receiptType!==kind)
 const rejected=!ambiguous&&kind==='REJECT'&&latest.status==='PROCESSED'
 const confirmed=!!(linked&&same.some(x=>String(x.id)===String(row.confirmedReceiptId)&&x.status==='PROCESSED'&&!x.isExpired)&&out.soNumber&&!ambiguous&&!rejected&&!['QUOTE','ACCEPT','REJECT'].includes(kind))
 const failure=rejected||['REJECTED','BOOKING_FAILED','FAILED'].includes(status)||['REJECTED','BOOKING_FAILED'].includes(row.subStatus)
 const timeline=Array.isArray(row.statusTimeline)?row.statusTimeline.map(x=>({status:safe(x.status),occurredTime:x.occurredTime})):null
 const conflict=ambiguous||evidence.conflict||failure&&confirmed||rejected&&!!linked||!!out?.confirmedReceiptId&&!linked
 const outcome=conflict?'证据冲突，人工核实':failure?'失败或拒绝':confirmed?'已核实放舱号':kind==='ACCEPT'?'货代接受，待确认放舱':kind==='QUOTE'?'报价待核实':kind==='CONFIRM'?'确认回执，待核实放舱':'待核实'
 return {status,outcome,mail:evidence.mail,sent:conflict?undefined:sent,eta:linked&&out.eta||row.eta,etd:linked&&out.etd||row.etd,so:linked?safe(out.soNumber):'',vessel:linked?safe(out.vesselName):'',voyage:linked?safe(out.voyageNumber):'',
  confirmed:confirmed&&!conflict,failure:failure&&!conflict,reply:conflict?undefined:replies[0],pending:!!conflict||evidence.mail.missing.length>0||!confirmed&&!failure&&!!(same.length||inbound.length||record&&!matched),
  inboxChecked:!conflict&&!!receipts&&receipts.total===same.length&&(!row.mailAnalysisRecordId||!!matched),
  timeline,timelineComplete:!!timeline?.length&&timeline.every(x=>Number.isFinite(time(x.occurredTime))),
  note:matched?safe(record.aiSummary):'',conflict:!!conflict,receiptCount:same.length,
  gaps:[!receipts&&'回执未读取',!result&&'结果未读取',!linked&&'放舱依据待核实',row.mailAnalysisRecordId&&!matched&&'邮件归属待核实',!Number.isFinite(time(linked&&out.eta||row.eta))&&'到港时间或时区待核实'].filter(Boolean)}
}
export function createWatches(db,getConfig,read=snapshot,clock=Date.now,notify){
 let queue=Promise.resolve()
 async function run(a){
  const env=getConfig(),resolved=bookingToken(env),key=resolved?.token
  if(!key)return {rows:[]}
  const owner=createHash('sha256').update(key).digest('hex')
  db.prepare('CREATE TABLE IF NOT EXISTS booking_watch(owner TEXT,id TEXT,body TEXT,PRIMARY KEY(owner,id))').run()
  const rows=db.prepare('SELECT body FROM booking_watch WHERE owner=?').bind(owner).all().results.map(x=>JSON.parse(x.body))
  const save=w=>db.prepare('INSERT OR REPLACE INTO booking_watch VALUES(?,?,?)').bind(owner,w.id,JSON.stringify(w)).run()
  async function deliver(w){
   const alerts=Object.values(w.issues).filter(x=>x.level!=='P3'&&x.unread&&x.state==='open'&&!x.notice)
   if(!w.desktop||!alerts.length||w.error||!notify)return
   const mark=event=>{for(const x of alerts){x.notice=event;x.events.push({event,at:clock()})}save(w)}
   mark('已请求本机通知')
   let accepted=false
   try{accepted=await notify()===true}catch{}
   mark(accepted?'已提交 macOS，展示待核实':'本机通知不可用，保留工作台提醒')
  }
  const check=async w=>{
   try{evaluate(w,await read(w,env),clock())}
   catch{w.error='本次核验失败，保留上次记录';w.next=clock()+15*60000}
   if(bookingToken(getConfig())?.token!==key)fail('请重新加载授权范围')
   save(w);await deliver(w)
  }
  const w=rows.find(x=>x.id===String(a.id))
  if(a.action==='start'){
   if(!orderId(a.id)||!safe(a.number)||safe(a.number)!==a.number||safe(a.node||'')!==(a.node||'')||w)fail('请核对订舱单，避免重复监控')
   const item={id:String(a.id),number:safe(a.number),issues:{},desktop:a.desktop===true,node:safe(a.node),due:a.due,sent:a.sent,baseline:a.baseline}
   if(item.sent&&(!Number.isFinite(time(item.sent))||time(item.sent)>clock()))fail('请填写已核实的发信时间')
   if(Boolean(item.node)!==Boolean(item.due)||item.due&&!Number.isFinite(time(item.due))||item.baseline&&!Number.isFinite(time(item.baseline)))fail('请核对节点与基准时间')
   evaluate(item,await read(item,env),clock())
   if(bookingToken(getConfig())?.token!==key)fail('请重新核对授权')
   save(item);rows.push(item);await deliver(item)
  }else if(a.action==='tick'){
   for(const item of rows.filter(x=>!x.paused&&x.next<=clock()))await check(item)
  }else if(a.action!=='list'){
   if(!w)fail('请先选择已监控的订舱单')
   if(a.action==='sent'){
    if(w.sent||a.confirm!==true||!Number.isFinite(time(a.sent))||time(a.sent)>clock())fail('请核对发信凭证，不能重复登记或使用未来时间')
    w.sent=a.sent
    await check(w)
   }else if(a.action==='refresh')await check(w)
   else if(a.action==='close'&&a.confirm===true){await check(w);closeIssue(w,a.issue,clock());save(w)}
   else if(a.action==='pause'){w.paused=!w.paused;save(w)}
   else if(a.action==='desktop'){w.desktop=a.enabled===true;save(w);await deliver(w)}
   else if(a.action==='ack'){for(const x of Object.values(w.issues))if(x.unread&&x.state!=='closed'){x.unread=false;x.events.push({at:clock(),event:'工作台已读'})}save(w)}
   else fail('请核对监控操作')
  }
  return {rows}
 }
 return a=>{const job=queue.then(()=>run(a));queue=job.catch(()=>{});return job}
}
