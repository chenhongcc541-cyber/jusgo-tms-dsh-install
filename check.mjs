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
const source=html.split('<script>')[1].split('</script>')[0]
const el={}, $=k=>el[k]??={value:'',setAttribute(){},showModal(){this.open=true},close(){this.open=false}}
const ctx=vm.createContext({$,window:{},goto(){},esc:String})
vm.runInContext('let modelIndex=0;'+source.slice(source.indexOf('let transport,modelOptions')),ctx)
let chosen,updates=0
const choices=[{label:'default'},{label:'test',provider:'example',model:'test'}]
ctx.window.initTms(async p=>{
 if(p.name==='host_auth_update')updates++
 return {structuredContent:{configured:{JUSLINK_KEY:true,FOURPL_KEY:true},remember:true,rememberAvailable:true}}
},choices,m=>chosen=m)
await ctx.settings()
assert.match($('d').innerHTML,/默认 API Key.*JUSLINK_KEY/s);assert.match($('d').innerHTML,/JUSGO_KEY.*高级授权设置.*FOURPL_KEY.*SKY_KEY/s);assert.doesNotMatch($('d').innerHTML,/id=provider/)
$('remember').checked=true
await $('saveDlg').onclick();ctx.pickModel();$('provider').value='1';$('setModel').onclick()
assert.equal(updates,0)
await ctx.settings()
$('JUSGO_KEY').value='fixture'
await Promise.all([$('saveDlg').onclick(),$('saveDlg').onclick()])
assert.equal(updates,1)
assert.equal(chosen.model,'test')
ctx.window.initTms(null,choices,null,{...chosen,verify:false})
assert.equal(vm.runInContext('modelIndex',ctx),1)
assert.equal(ctx.authLabel({},'JUSGO_KEY'),'待配置')
console.log('Authorization status, empty input, duplicate save and model selection passed')
const {createAuth,runtimeStore}=await import('./auth.mjs')
const a=createAuth('',runtimeStore({underNodeTest:true}))
a.update({keys:{JUSLINK_KEY:'a'.repeat(12),JUSGO_KEY:'b'.repeat(12)},remember:true})
assert.equal(a.update({clear:['JUSGO_KEY'],remember:true}).configured.JUSGO_KEY,false)
assert.equal(a.status().configured.JUSLINK_KEY,true)
assert.equal(Object.values(a.disconnect().configured).some(Boolean),false)
ctx.window.initTms(async p=>({structuredContent:p.name==='host_auth_status'?{configured:{JUSLINK_KEY:true}}:{rows:[],total:0}}),choices,null)
assert.equal((await ctx.diagnose()).match(/已响应/g).length,5)
