import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {apply} from './index.js'
const html=readFileSync(new URL('./ui.html',import.meta.url),'utf8')
new vm.Script(html.split('<script>')[1].split('</script>')[0])
let api,client
apply({connection:{fetch:{register:x=>api=x}}})
vm.runInNewContext(readFileSync(new URL('./client.js',import.meta.url),'utf8'),{window:{__ModuleLoader__:{load:x=>client=x.factory(()=>({createElement(){}}))}}})
const slots=[]
client.apply({slots:{inject:(k,f)=>f(),register:x=>slots.push(x)},effect(){}})
assert.equal(slots.length,2)
const post=async(name,args={},flag=true)=>(await api.fetch(new Request('http://localhost/api/jusgo.v9',{method:'POST',headers:flag?{'x-jusgo-v9':'1'}:{},body:JSON.stringify({name,arguments:args})})))
assert.equal((await post('tms_plan',{},false)).status,403)
assert.equal((await (await post('tms_booking_commit')).json()).isError,true)
console.log('DSH slots, HTML syntax and read-only checks passed')
const {run}=await import('./core.mjs')
const original=globalThis.fetch
try{
 globalThis.fetch=async(url,opt)=>{
 assert.equal(opt.redirect,'error')
 return Response.json({success:true,data:{content:[],totalElements:0,totalPages:0}})
 }
 for(const [name,args] of Object.entries({tms_plan:{operation:'plan-list',page:1},tms_schedule:{pol:'CNSHA',pod:'USLAX',etd:'2027-01-01'},tms_orders:{},tms_4pl:{},tms_sky:{}})){
 const d=await run(name,args,{JUSLINK_KEY:'fixture'})
 assert.equal(d.rows.length,0)
 }
}finally{globalThis.fetch=original}
console.log('Five read adapters passed with synthetic responses')
