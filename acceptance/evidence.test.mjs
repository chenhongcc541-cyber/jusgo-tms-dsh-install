import {test} from 'node:test'
import assert from 'node:assert/strict'
import {template,verify} from './evidence.mjs'
const sha='f'.repeat(40)
const read=n=>Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.from(n)])
function fixture(){
 const r=template(sha)
 Object.assign(r,{independentReview:true,openP0:0,openP1:0})
 for(const x of r.rows)if(x.status!=='excluded'){
  Object.assign(x,{status:'pass',actual:'synthetic test only',caseAlias:'demo'})
  for(const k in x.evidence)x.evidence[k]=x.id+k
 }
 return r
}
test('fixture checks structure only',()=>verify(fixture(),sha,read))
for(const [name,change] of Object.entries({
 'old revision':r=>r.sha='0'.repeat(40),
 'offline tests only':r=>r.rows.forEach(x=>x.evidence={tests:'test.log'}),
 'missing receipt':r=>delete r.rows.find(x=>x.id==='R05a').evidence.readback,
 'different order':r=>r.rows.find(x=>x.id==='R10').caseAlias='other',
 'no dark screenshot':r=>delete r.rows.find(x=>x.id==='V10').evidence.dark,
 'repeated logs':r=>r.rows[0].evidence.native=r.rows[1].evidence.native,
 'excluded as pass':r=>r.rows.find(x=>x.id==='R09').status='pass',
 'missing row':r=>r.rows.pop(),
 'blocked':r=>r.rows[0].status='blocked',
 'open P1':r=>r.openP1=1,
 'no review':r=>r.independentReview=false
}))test('reject '+name,()=>{const r=fixture();change(r);assert.throws(()=>verify(r,sha,read))})
