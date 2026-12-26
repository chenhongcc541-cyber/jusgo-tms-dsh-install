import {createAuth} from '../auth.mjs'
import {pathToFileURL} from 'node:url'
export async function audit(codes,env,request=fetch){
 if(codes.length!==6||new Set(codes).size!==6||codes.some(c=>!/^[A-Z0-9_]{2,60}$/.test(c)))throw Error()
 const c=env.CONNECTORS.tms_4pl,key=env.FOURPL_KEY||env.JUSLINK_KEY
 if(!key||new URL(c.url).origin!=='https://uat.jusda.ai')throw Error()
 const groups=['4PL_TPM_CONTAINER','4PL_TPM_SEA']
 const data=await Promise.all(groups.map(async group=>{
  const r=await request(new URL('/api/juslink-sccp-milestone/tenants/me/groups/'+group+'/milestones',c.url),{headers:{...c.headers,Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
  const body=await r.json(),list=Array.isArray(body)?body:body?.success===true?body.data:null
  if(!Array.isArray(list)||!list.length)throw Error()
  return list
 }))
 const results=codes.map(code=>{
  const matches=data.flatMap((list,i)=>list.filter(x=>x?.code?.trim()===code).map(x=>({group:groups[i],name:typeof x.name==='string'?x.name.trim():''})))
  const names=new Set(matches.map(x=>x.name))
  const valid=names.size===1&&/\p{Script=Han}/u.test(matches[0].name)&&!/(未知|待核实|待确认|暂无节点|证据不足)/.test(matches[0].name)
  return {code,groups:[...new Set(matches.map(x=>x.group))],name:valid?matches[0].name:null,status:valid?'verified':names.size>1?'conflict':matches.length?'invalid':'missing'}
 })
 return {pass:results.every(x=>x.status==='verified'),results}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const result=await audit(process.argv.slice(2),createAuth().config());console.log(JSON.stringify(result));if(!result.pass)process.exitCode=1}
 catch{console.error('BLOCKED: check six codes, authorized runtime and UAT dictionary access');process.exitCode=2}
}
