// Read-only acceptance in the authorized runtime. Never print identifiers, codes, names or credentials.
import {handle} from '../local.mjs'
import {modelFacts} from '../progress.mjs'
async function read(name,page=0){
 const response=await handle({id:1,method:'tools/call',params:{name,arguments:{page}}})
 const data=response.result?.structuredContent
 if(response.result?.isError||!Array.isArray(data?.rows))throw Error()
 return data
}
async function check(){
 const first=await read('tms_4pl')
 const rows=[...first.rows]
 for(const page of [...new Set([1,2,40,80,120,first.pages-1])]){
  if(page>0&&page<first.pages)rows.push(...(await read('tms_4pl',page)).rows)
 }
 const sky=(await read('tms_sky')).rows
 const codes=new Map()
 let unresolved=0,conflicts=0,dictionary=0
 for(const r of rows){
  if(!r.currentMilestoneCode)continue
  if(!r.milestoneName){unresolved++;continue}
  if(r.nodeSource==='dictionary')dictionary++
  if(codes.has(r.currentMilestoneCode)&&codes.get(r.currentMilestoneCode)!==r.milestoneName)conflicts++
  codes.set(r.currentMilestoneCode,r.milestoneName)
 }
 const invalid=modelFacts({rows:[...rows,...sky]}).rows.filter(r=>!r.progress||/证据不足|节点待核实|节点记录待确认/.test(r.progress)).length
 const pass=rows.length>0&&sky.length>0&&dictionary>0&&!unresolved&&!conflicts&&!invalid&&codes.size>0
 console.log(JSON.stringify({pass,orders:rows.length,tracking:sky.length,distinctMapped:codes.size,dictionary,unresolved,conflicts,invalid}))
 if(!pass)process.exitCode=1
}
check().catch(()=>{console.error('BLOCKED: required authorized UAT read unavailable');process.exitCode=2})
