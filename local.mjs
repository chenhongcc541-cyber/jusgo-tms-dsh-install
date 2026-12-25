import {readFileSync,mkdirSync,existsSync,chmodSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {parseEnv} from 'node:util'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {rpc} from './core.mjs'
const base=process.env.TMS_HOME||join(homedir(),'.jusgo-tms'),file=join(base,'uat.env')
const ai=join(base,'ai.env')
const config={...existsSync(ai)?parseEnv(readFileSync(ai,'utf8')):{},...existsSync(file)?parseEnv(readFileSync(file,'utf8')):{},...process.env}
const connectorFile=join(base,'connectors.json')
try{if(existsSync(connectorFile))config.CONNECTORS=JSON.parse(readFileSync(connectorFile,'utf8'))}catch{config.CONNECTORS={}}
const owner=createHash('sha256').update(JSON.stringify(['FOURPL_KEY','JUSGO_KEY','SKY_KEY','JUSLINK_KEY'].map(k=>config[k]||''))).digest('hex')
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
export const handle=j=>rpc(j,config,owner)
