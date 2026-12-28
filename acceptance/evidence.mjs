import {readFileSync,realpathSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,relative,dirname,isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
const matrix=readFileSync(resolve(dir,'MATRIX.md'),'utf8')
const specs=[...matrix.matchAll(/^\| ([RVG]\d\d[a-z]?) \| (\w+) \|/gm)].map(([,id,type])=>({id,type}))
const kinds={chain:['uat','readback'],host:['native','interaction'],visual:['light','dark','metrics'],live:['uat','audit'],archive:[]}
const check=(v,m)=>{if(!v)throw Error(m)}
check(specs.length===36&&new Set(specs.map(x=>x.id)).size===36&&specs.every(x=>Object.hasOwn(kinds,x.type)),'矩阵不完整')
const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim()
function template(sha){
 return {sha,openP0:null,openP1:null,independentReview:false,rows:specs.map(({id,type})=>({id,status:type==='archive'?'excluded':'pending',actual:'',...type==='chain'&&{caseAlias:''},evidence:Object.fromEntries(kinds[type].map(k=>[k,'']))}))}
}
export function verify(report,sha,read){
 check(report.sha===sha&&/^[0-9a-f]{40}$/.test(sha),'受测提交不一致')
 check(report.openP0===0&&report.openP1===0&&report.independentReview===true,'未完成独立复核或存在严重缺陷')
 check(report.rows.length===specs.length,'用例数量不符')
 const hashes=new Set(),chain=new Set()
 for(const {id,type} of specs){
  const row=report.rows.find(x=>x.id===id)
  check(row,'缺少 '+id)
  if(type==='archive'){check(row.status==='excluded',id+' 必须单列范围外');continue}
  check(row.status==='pass'&&typeof row.actual==='string'&&row.actual.trim().length>=8,id+' 未通过或无实际观察')
  if(type==='chain'){check(typeof row.caseAlias==='string'&&row.caseAlias.trim(),id+' 缺少同票别名');chain.add(row.caseAlias)}
  for(const k of kinds[type]){
   const name=row.evidence?.[k]
   check(typeof name==='string'&&name.trim(),id+' 缺少 '+k)
   const bytes=read(name)
   check(bytes.length>0,id+' 空证据')
   if(['light','dark'].includes(k))check(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a',id+' 需 PNG 截图')
   const hash=createHash('sha256').update(bytes).digest('hex')
   check(!hashes.has(hash),id+' 证据内容重复，请分项截取真实证据')
   hashes.add(hash)
  }
 }
 check(chain.size===1,'主线混用了不同票')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const sha=git('rev-parse','HEAD'),arg=process.argv[2]
  if(arg==='--template')console.log(JSON.stringify(template(sha),null,2))
  else{
   const file=realpathSync(arg),base=dirname(file),repo=realpathSync(git('rev-parse','--show-toplevel'))
   const inside=(root,path)=>{const rel=relative(root,path);return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../')}
   check(!inside(repo,file),'报告须保存在仓库外')
   check(!git('status','--porcelain'),'工作树有未提交变动')
   verify(JSON.parse(readFileSync(file,'utf8')),sha,name=>{
    const p=realpathSync(resolve(base,name))
    check(!isAbsolute(name)&&inside(base,p)&&!inside(repo,p)&&statSync(p).isFile(),'证据路径无效')
    return readFileSync(p)
   })
   console.log('材料结构检查通过。仍须逐项核实真实性和远端版本，未发布。')
  }
 }catch(e){console.error('停止发布',e.message);process.exitCode=1}
}
export {template}
