import test from 'node:test'
import assert from 'node:assert/strict'
import {audit} from './dictionary.mjs'
const codes=Array.from({length:6},(_,i)=>'QA_'+i),env={CONNECTORS:{tms_4pl:{url:'https://uat.jusda.ai/'}},JUSLINK_KEY:'dummy'}
const run=(edit)=>audit(codes,env,url=>({ok:true,json:()=>edit(codes.map(code=>({code,name:'测试节点'})),url.pathname.includes('CONTAINER'))}))
test('all six required',async()=>{assert.ok((await run(x=>x)).pass);assert.equal((await run(x=>x.slice(1))).results[0].status,'missing')})
test('conflict and placeholders block',async()=>{assert.equal((await run((x,c)=>c?x:[...x,{code:codes[0],name:'其他'}])).results[0].status,'conflict');assert.equal((await run(x=>x.map(y=>({...y,name:'未知'})))).pass,false)})
test('unavailable does not mean absent',async()=>{await assert.rejects(run(()=>[]));await assert.rejects(audit(codes.slice(1),env))})
