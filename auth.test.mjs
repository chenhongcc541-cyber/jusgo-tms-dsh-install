import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createAuth,validateProfile,runtimeStore,storageService} from './auth.mjs'
test('default and independent keys: preserve blank, clear, restore and disconnect',()=>{
 const dir=mkdtempSync(join(tmpdir(),'tms-auth-')),vault=new Map(),store={available:true,read:k=>vault.get(k),write:(k,v)=>vault.set(k,v),remove:k=>vault.delete(k)}
 let a=createAuth(dir,store)
 assert.equal(a.status().configured.JUSLINK_KEY,false)
 const status=a.update({keys:{JUSLINK_KEY:'fixture-default',SKY_KEY:'fixture-specific'},remember:true})
 assert.equal(status.configured.SKY_KEY,true);assert.doesNotMatch(JSON.stringify(status),/fixture/)
 a=createAuth(dir,store);assert.equal(a.config().SKY_KEY,'fixture-specific')
 a.update({keys:{SKY_KEY:''},remember:true});assert.equal(a.config().SKY_KEY,'fixture-specific')
 a.update({clear:['SKY_KEY'],remember:true});assert.equal(a.config().SKY_KEY,undefined);assert.equal(a.config().JUSLINK_KEY,'fixture-default')
 a.disconnect();assert.equal(vault.size,0);assert.deepEqual(readdirSync(dir),[])
})
test('no secure store means session-only and no key files',()=>{
 const dir=mkdtempSync(join(tmpdir(),'tms-auth-')),store={available:false}
 const a=createAuth(dir,store)
 assert.equal(a.update({keys:{JUSLINK_KEY:'fixture-default'},remember:true}).remember,false)
 assert.deepEqual(readdirSync(dir),[]);assert.equal(createAuth(dir,store).config().JUSLINK_KEY,undefined)
})
test('profile schema refuses unsafe protocol and credential headers',()=>{
 const p=Object.fromEntries(['tms_4pl','tms_sky','tms_schedule'].map(k=>[k,{url:'https://example.invalid/query',rowsPath:'rows',fields:{}}]))
 assert.equal(validateProfile(p),p)
 assert.throws(()=>validateProfile({...p,tms_sky:{...p.tms_sky,headers:{Authorization:'fixture'}}}))
 assert.throws(()=>validateProfile({...p,tms_sky:{...p.tms_sky,url:'http://example.invalid'}}))
})

test('new installation uses bundled read-only config; caller cannot replace targets',()=>{
 const dir=mkdtempSync(join(tmpdir(),'tms-auth-')),a=createAuth(dir,{available:false})
 assert.equal(Object.keys(a.config().CONNECTORS).length,3)
 assert.throws(()=>a.update({profile:'{}',keys:{JUSLINK_KEY:'fixture-default'}}))
 assert.equal(a.config().JUSLINK_KEY,undefined)
 assert.throws(()=>a.update({keys:{JUSLINK_KEY:'short'}}))
 assert.equal(a.config().JUSLINK_KEY,undefined)
 assert.deepEqual(readdirSync(dir),[])
})

test('unit tests never access system secure storage; isolated QA profile never shares normal keychain service',()=>{
 const calls=[]
 const factory=name=>{calls.push(name);return {available:false}}
 const a=createAuth('/tmp/qa',runtimeStore({explicitHome:'/tmp/qa',underNodeTest:true},factory))
 a.update({keys:{JUSLINK_KEY:'synthetic-qa-fixture'},remember:true})
 assert.equal(a.status().configured.JUSLINK_KEY,true)
 a.disconnect()
 assert.equal(calls.length,0)
 runtimeStore({explicitHome:'/tmp/qa'},factory)
 runtimeStore({explicitHome:'/tmp/qa-other'},factory)
 runtimeStore({},factory)
 assert.equal(calls.length,3)
 assert.equal(new Set(calls).size,3)
 assert.match(calls[0],/\.isolated\.[a-f0-9]{24}$/)
 assert.equal(calls[2],storageService())
 assert.equal(storageService('/tmp/qa/.'),storageService('/tmp/qa'))
})
