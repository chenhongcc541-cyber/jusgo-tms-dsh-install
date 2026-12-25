import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,renameSync,mkdirSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
const slots=['JUSLINK_KEY','FOURPL_KEY','SKY_KEY','JUSGO_KEY']
const systems=['tms_4pl','tms_sky','tms_schedule']
const service='international-tms-dsh.local-auth.v1'
export function macStore(){
 const run=(args,input)=>spawnSync('/usr/bin/security',args,{input,encoding:'utf8',timeout:15000,maxBuffer:32768})
 return {available:process.platform==='darwin',read(k){const r=run(['find-generic-password','-s',service,'-a',k,'-w']);return r.status===0?r.stdout.trim():''},
 write(k,v){const hex=Buffer.from(v,'utf8').toString('hex');const r=run(['-i'],'add-generic-password -U -s '+service+' -a '+k+' -X '+hex+'\n');if(r.status!==0||this.read(k)!==v)throw Error('无法保存至系统钥匙串，请检查系统授权')},
 remove(k){const r=run(['delete-generic-password','-s',service,'-a',k]);if(r.status!==0&&this.read(k))throw Error('无法清除系统钥匙串，请检查系统授权')}}
}
export function validateProfile(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!systems.includes(k))||!systems.every(k=>p[k]))throw Error('请使用管理员提供的完整连接描述文件')
 for(const c of Object.values(p)){
  let u;try{u=new URL(c.url)}catch{throw Error('连接描述地址无效')}
  if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search||typeof c.rowsPath!=='string'||!c.fields||Object.keys(c.headers||{}).some(k=>!['clientid','accept-language'].includes(k.toLowerCase())))throw Error('连接描述含不支持的地址或请求头')
 }
 return p
}
export function createAuth(base,store=macStore()){
 const file=join(base,'connectors.json');let profile={},keys={},restored=false,remember=false
 try{profile=validateProfile(JSON.parse(readFileSync(file,'utf8')))}catch{}
 function load(){if(restored)return;restored=true;if(store.available){for(const k of slots){const v=store.read(k);if(v)keys[k]=v}remember=Object.keys(keys).length>0}}
 const status=()=>{load();return {configured:Object.fromEntries(slots.map(k=>[k,!!keys[k]])),profile:systems.every(k=>profile[k]),remember,rememberAvailable:store.available}}
 function update(a={}){
  load();let next={...keys},nextProfile=profile
  if(a.profile!=null){if(typeof a.profile!=='string'||a.profile.length>200000)throw Error('连接描述文件无效');try{nextProfile=validateProfile(JSON.parse(a.profile))}catch{throw Error('请使用管理员提供的有效连接描述文件')}}
  for(const k of slots){const v=a.keys?.[k];if(a.clear?.includes(k))delete next[k];else if(v){if(typeof v!=='string'||v.length>4096||/[\x00-\x20\x7f]/.test(v))throw Error('API Key 格式无效');next[k]=v}}
  const keep=a.remember===true&&store.available
  if(keep){for(const k of slots){if(next[k])store.write(k,next[k]);else store.remove(k)}}
  else if(store.available){for(const k of slots)store.remove(k)}
  if(a.profile!=null){mkdirSync(base,{recursive:true,mode:0o700});const tmp=file+'.'+process.pid+'.tmp';try{writeFileSync(tmp,JSON.stringify(nextProfile),{mode:0o600,flag:'wx'});renameSync(tmp,file)}finally{try{unlinkSync(tmp)}catch{}}}
  keys=next;profile=nextProfile;remember=keep;return status()
 }
 function disconnect(){load();if(store.available)for(const k of slots)store.remove(k);keys={};remember=false;return status()}
 return {status,update,disconnect,config(){load();return {...keys,CONNECTORS:profile}}}
}
