import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {answer} from './host.mjs'
import vm from 'node:vm'
test('DSH current session and user selection',async()=>{
 let current={provider:'first',model:'a'},received=[],frame,send,options
 const ctx={uiSession:{adapter:{current:{getSnapshot:()=>({key:'abc'})}}},modelDirectories:{directoryFor:id=>({load:async()=>({current,groups:[{id:'first',models:[{id:'a'},{id:'b'}]}]})})},layout:{panelInfo:{getSnapshot:()=>({activePanelId:'jusgo-v9-dsh'})}},slots:{inject:(_,cb)=>cb(),register:(s,cb)=>{if(s.name==='main')cb() }},effect:()=>{}}
 const react={useSyncExternalStore:(_,f)=>f(),createElement:(f,p)=>typeof f==='function'?f(p):frame=p}
 const win={__ModuleLoader__:{load:m=>m.factory(()=>react).apply(ctx)}}
 vm.runInNewContext(readFileSync('client.js','utf8'),{window:win,AbortSignal,fetch:async(_,o)=>{received.push(JSON.parse(o.body));return {ok:true,json:()=>({})}}})
 await frame.onLoad({currentTarget:{contentWindow:{initTms:(fn,l)=>{send=fn;options=l}}}})
 assert.equal(options.length,4)
 const ask=i=>send({name:'tms_chat',arguments:{modelIndex:i,question:'hello',history:'prior'}})
 await ask(0);await ask(2);await ask(0);current.model='b';await ask(0);await ask(3)
 assert.deepEqual(received.map(r=>r.arguments.model),['a','b','a','b',undefined]);assert.equal(received[1].arguments.history,'');assert.equal(received[4].name,'tms_chat')
})
test('model unavailable never falls back',async()=>assert.rejects(answer({isModelInCatalog:async()=>false},{question:'你好',provider:'a',model:'b'}),/不可用/))
test('stream assembly',async()=>{
 const llm={isModelInCatalog:async()=>true,async *stream(){yield {type:'text-delta',text:'{"reply":'};yield {type:'text-delta',text:'"ok"}'};yield {type:'finish',reason:{kind:'stop'}}}}
 assert.equal((await answer(llm,{question:'hello',provider:'a',model:'b'})).answer,'ok')
})
test('model may not write',async()=>{
 const llm={isModelInCatalog:async()=>true,async *stream(){yield {type:'text-delta',text:'{"calls":[{"name":"tms_follow"}]}'};yield {type:'finish',reason:{kind:'stop'}}}}
 await assert.rejects(answer(llm,{question:'hello',provider:'a',model:'b'}),/只读/)
})
