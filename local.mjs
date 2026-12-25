import {readFileSync,mkdirSync,existsSync,chmodSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {parseEnv} from 'node:util'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {rpc} from './core.mjs'
import {createAuth} from './auth.mjs'
const base=process.env.TMS_HOME||join(homedir(),'.jusgo-tms')
const ai=join(base,'ai.env')
const aiConfig=existsSync(ai)?parseEnv(readFileSync(ai,'utf8')):{}
const auth=createAuth(base)
export const authAction=(name,a)=>name==='host_auth_status'?auth.status():name==='host_auth_update'?auth.update(a):name==='host_auth_disconnect'?auth.disconnect():null
const config={}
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
export const handle=j=>{const current=auth.config(),owner=createHash('sha256').update(JSON.stringify(['FOURPL_KEY','JUSGO_KEY','SKY_KEY','JUSLINK_KEY'].map(k=>current[k]||''))).digest('hex');return rpc(j,{...aiConfig,...config,...current},owner)}
