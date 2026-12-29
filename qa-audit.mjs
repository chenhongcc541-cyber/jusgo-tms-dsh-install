// V9 UX 深度与首屏信息审计（计算样式 + 层级结构证据）
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('./ui.html',import.meta.url),'utf8')
const fixture={
 track:{masterBillNo:'QATEST987654321',polFiveCode:'CNSHA',podFiveCode:'AUMEL',milestoneName:'起运港离港延误'},
 row:{shipmentNo:'QA-ORDER-10001',masterBill:'QATEST987654321',originStandardCode:'CNSHA',destinationStandardCode:'AUMEL',currentMilestoneCode:'RCVE'},
 schedule:{vessel:'SEAGULL',voyage:'17E',scac:'ZIMU',polCode:'CNSHA',podCode:'AUMEL',etd:'2027-01-01',eta:'2027-01-20',isTransit:0,cyCutoff:'2026-12-30',transitTime:19},
}
const browser=await chromium.launch({headless:true})
const page=await browser.newPage({viewport:{width:1366,height:850}})
await page.setContent(html)
await page.evaluate(f=>{
 const result=rows=>({structuredContent:{rows,total:rows.length,pages:1,page:0,queriedAt:new Date().toISOString()}})
 const init=async p=>{
  if(p.name==='host_auth_status')return {structuredContent:{configured:{JUSGO_KEY:true,JUSLINK_KEY:true},remember:true,rememberAvailable:true,bookingWrite:true}}
  if(p.name==='tms_sky')return result([f.track])
  if(p.name==='tms_4pl')return result([f.row])
  if(p.name==='tms_schedule')return result([f.schedule])
  return {structuredContent:{rows:[]}}
 }
 window.initTms(init,[{label:'跟随 DSH 当前会话'}])
},fixture)
await page.waitForTimeout(400)
const audit=await page.evaluate(()=>{
 const report={home:{},clickableTopLevel:[],dialogs:{count:0,nested:[],triggers:[]},bookingDraft:{}}
 const firstScreen=sel=>{const e=document.querySelector(sel);if(!e)return null;const r=e.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),visibleIn850:r.top<850&&r.bottom>0}}
 report.home.firstScreenKeyInfo={
  brand: !!document.querySelector('.wordmark b'),
  navCount: [...document.querySelectorAll('.top6 nav button')].map(b=>b.textContent.trim()),
  toolsCount: [...document.querySelectorAll('.top6 .tools button')].map(b=>(b.getAttribute('aria-label')||b.title||b.textContent.trim()).slice(0,12)),
  sceneEntries: [...document.querySelectorAll('.pick6 button, .pills button, [data-a]')].slice(0,8).map(b=>b.textContent.trim()).filter(Boolean),
  composer: firstScreen('.compact-composer'),
  homeReplies: firstScreen('.home-replies'),
  ledgerVisible: firstScreen('.ledger'),
  h1: document.querySelector('h1,h2')?.textContent.slice(0,30),
 }
 // 订舱草稿页信息层级
 enterBooking('','draft')
 report.bookingDraft.firstScreen={
  sixFormVisible: [...document.querySelectorAll('.flow17 .inputs label')].map(l=>l.querySelector('span,small')?.textContent).filter(Boolean),
  assistPanel: !!document.querySelector('.assist17'),
  sailingsAfterFill: null,
 }
 return report
},fixture)
console.log(JSON.stringify(audit.home.firstScreenKeyInfo,null,1))
console.log('bookingDraft:',JSON.stringify(audit.bookingDraft.firstScreen.sixFormVisible??audit.bookingDraft.firstScreen,null,1))
await browser.close()
