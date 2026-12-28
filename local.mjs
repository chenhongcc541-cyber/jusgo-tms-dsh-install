import {readFileSync,mkdirSync,existsSync,chmodSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {parseEnv} from 'node:util'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {rpc} from './core.mjs'
import {bookingActions,panelPolicy} from './booking-actions.mjs'
import {createAuth,runtimeStore} from './auth.mjs'
const qaMode=process.env.TMS_QA_PROFILE==='1'
if(qaMode&&!process.env.TMS_HOME)throw Error('QA 环境必须指定独立 TMS_HOME')
const base=process.env.TMS_HOME||join(homedir(),'.jusgo-tms')
const ai=join(base,'ai.env')
const aiConfig=existsSync(ai)?parseEnv(readFileSync(ai,'utf8')):{}
const auth=createAuth(base,runtimeStore({explicitHome:qaMode?base:undefined,underNodeTest:!!process.env.NODE_TEST_CONTEXT||process.env.TMS_UNIT_TEST==='1'}))
const actions=bookingActions({ledger:()=>config.DB,getConfig:()=>({...auth.config(),...hostBooking()})})
export const bookingAction=actions.run
// Reuse the approved UAT booking authorization that already exists on this
// host (the original booking tool's stored credential). Node unit tests must
// not read host credentials or send real requests.
const hostBooking=()=>{
  if(!!process.env.NODE_TEST_CONTEXT||process.env.TMS_UNIT_TEST==='1')return{}
  const t=process.env.JUSGO_BOOKING_UAT_TOKEN
  return typeof t==='string'&&t?{JUSGO_BOOKING_UAT_TOKEN:t}:{}
}
export const authAction=(name,a)=>{
 if(name!=='host_auth_status')actions.reset()
 const state=name==='host_auth_status'?auth.status():name==='host_auth_update'?auth.update(a):name==='host_auth_disconnect'?auth.disconnect():null
  return state&&{...state,bookingWrite:panelPolicy({...auth.config(),...hostBooking()})==='confirm'}
}
const config={...hostBooking()}
let db
config.DB={prepare(sql){
 if(!db){
  const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite')
  mkdirSync(base,{recursive:true,mode:0o700})
  const path=join(base,'follow.sqlite')
  db=new DatabaseSync(path);chmodSync(path,0o600)
 }
 const stmt=db.prepare(sql);let args=[]
 return {bind(...values){args=values;return this},run(){return {meta:stmt.run(...args)}},all(){return {results:stmt.all(...args)}}}
}}
import {createWatches} from './watch.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
async function macAlert(){
 if(process.platform!=='darwin'||qaMode||process.env.NODE_TEST_CONTEXT)return false
 await promisify(execFile)('/usr/bin/osascript',['-e','display notification "有新的重要订舱异常，请打开跟进中心核对。" with title "国际海空 TMS"'],{timeout:5000})
 return true
}
export const watchAction=createWatches(config.DB,()=>auth.config(),undefined,Date.now,macAlert)
export const handle=(j,signal)=>{const current={...hostBooking(),...auth.config()},owner=createHash('sha256').update(JSON.stringify(['FOURPL_KEY','JUSGO_KEY','SKY_KEY','JUSLINK_KEY','JUSGO_BOOKING_UAT_TOKEN'].map(k=>current[k]||''))).digest('hex');return rpc(j,{...aiConfig,...config,...current,...signal&&{QA_SIGNAL:signal}},owner)}
