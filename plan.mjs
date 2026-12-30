export const planSpecs={tms_plan:['查询运输计划',{type:'object',properties:{operation:{type:'string',enum:['plan-list','plan-detail','quote']},page:{type:'integer'},number:{type:'string',maxLength:100},id:{type:'string',maxLength:19},input:{type:'string',maxLength:16000}},required:['operation'],additionalProperties:false}]}
export async function plan(a,env){
 const token=env.FOURPL_KEY||env.JUSLINK_KEY
 if(!token)throw Error('未配置运输计划授权')
 const detail=a.operation==='plan-detail',quote=a.operation==='quote'
 if(detail&&!/^[1-9]\d{0,18}$/.test(a.id))throw Error('请核对计划 ID')
 const path=quote?'logistics-estimate/calculate':detail?'logistics-plans/'+a.id:'logistics-plans/page-search?page='+((a.page||1)-1)+'&size=20'
 const r=await fetch('https://mpuat.jus-link.com/api/juslink-4pl-spm-app/'+path,{method:detail?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(25000),headers:{Authorization:'Bearer '+token,clientId:'juslink_4pl_spm_app','Accept-Language':'zh-CN','Content-Type':'application/json'},body:detail?undefined:quote?a.input:JSON.stringify(a.number?{planNoLike:a.number}:{})})
 if(!r.ok)throw Error('UAT HTTP '+r.status)
 const data=JSON.parse((await r.text()).replace(/("(?:id|\w+Id)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"'),(k,v)=>/password|secret|token|authorization|apiKey/i.test(k)?undefined:v)
 if(data.success===false)throw Error('UAT 计划查询失败')
 const d=data.data??data
 if(detail){if(String(d.id)!==a.id)throw Error('请核实计划号');return {detail:d}}
 if(quote)return {rows:d.map(x=>({...x,selectedEstimate:{estimateGroups:(x.estimateGroup||[]).map(g=>({estimateGroup:g.estimateGroup,chargeItems:g.estimateItemList||[]}))}}))}
 if(!Array.isArray(d.content))throw Error('UAT 计划列表格式异常')
 return {rows:d.content,total:d.totalElements,pages:d.totalPages}
}
