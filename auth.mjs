import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {connectorProfile} from './connector-profile.mjs'
const slots=['JUSLINK_KEY','FOURPL_KEY','SKY_KEY','JUSGO_KEY']
const systems=['tms_4pl','tms_sky','tms_schedule']
const service='international-tms-dsh.local-auth.v1'
export function macStore(serviceName=service){
 const run=(args,input)=>spawnSync('/usr/bin/security',args,{input,encoding:'utf8',timeout:15000,maxBuffer:32768})
 return {available:process.platform==='darwin',read(k){const r=run(['find-generic-password','-s',serviceName,'-a',k,'-w']);return r.status===0?r.stdout.trim():''},
 write(k,v){const hex=Buffer.from(v,'utf8').toString('hex');const r=run(['-i'],'add-generic-password -U -s '+serviceName+' -a '+k+' -X '+hex+'\n');if(r.status!==0||this.read(k)!==v)throw Error('无法保存至系统钥匙串，请检查系统授权')},
 remove(k){const r=run(['delete-generic-password','-s',serviceName,'-a',k]);if(r.status!==0&&this.read(k))throw Error('无法清除系统钥匙串，请检查系统授权')}}
}
// An explicit isolated QA home never shares the normal Keychain service.
export const storageService=home=>home?service+'.isolated.'+createHash('sha256').update(resolve(home)).digest('hex').slice(0,24):service
export function runtimeStore({explicitHome,underNodeTest=false}={},factory=macStore){
 if(underNodeTest){
  // Tests must not read or write the system Keychain, even on macOS.
  const map=new Map()
  return {available:true,read:k=>map.get(k)||'',write:(k,v)=>map.set(k,v),remove:k=>map.delete(k)}
 }
 return factory(storageService(explicitHome))
}
export function validateProfile(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!systems.includes(k))||!systems.every(k=>p[k]))throw Error('插件业务连接配置不完整')
 for(const c of Object.values(p)){
  let u;try{u=new URL(c.url)}catch{throw Error('插件业务连接配置地址无效')}
  if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search||typeof c.rowsPath!=='string'||!c.fields||Object.keys(c.headers||{}).some(k=>!['clientid','accept-language'].includes(k.toLowerCase())))throw Error('插件业务连接配置不受支持')
 }
 return p
}
export function createAuth(base,store=macStore()){
 const profile=validateProfile(connectorProfile);let keys={},restored=false,remember=false
 function load(){if(restored)return;restored=true;if(store.available){for(const k of slots){const v=store.read(k);if(v)keys[k]=v}remember=Object.keys(keys).length>0}}
 const status=()=>{load();return {configured:Object.fromEntries(slots.map(k=>[k,!!keys[k]])),remember,rememberAvailable:store.available}}
 function update(a={}){
  load();let next={...keys}
  if(a.profile!==undefined)throw Error('不支持外部连接配置')
  for(const k of slots){let v=a.keys?.[k];if(['JUSGO_KEY','JUSLINK_KEY'].includes(k)&&typeof v==='string')v=v.trim().replace(/^Bearer\s+/i,'');if(a.clear?.includes(k))delete next[k];else if(v){if(typeof v!=='string'||!/^[A-Za-z0-9._~+/-]{10,2048}={0,2}$/.test(v))throw Error('API Key 格式无效');next[k]=v}}
  const keep=a.remember===true&&store.available
  if(keep){for(const k of slots){if(next[k])store.write(k,next[k]);else store.remove(k)}}
  else if(store.available){for(const k of slots)store.remove(k)}
  keys=next;remember=keep;return status()
 }
 function disconnect(){load();if(store.available)for(const k of slots)store.remove(k);keys={};remember=false;return status()}
 return {status,update,disconnect,config(){load();return {...keys,CONNECTORS:profile}}}
}

