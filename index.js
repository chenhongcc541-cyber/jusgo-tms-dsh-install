import {handle,authAction,bookingAction,watchAction} from './local.mjs'
import {answer,hostVerify} from './host.mjs'
export const name='jusgo-v9-dsh'
export const inject=['connection','llm']
export function apply(ctx){
 let agentToolReady=false
 if(typeof ctx.effect==='function')ctx.effect(()=>{
  let running=false
  const tick=async()=>{if(running)return;running=true;try{await watchAction({action:'tick'})}catch{}finally{running=false}}
  const timer=setInterval(tick,60000);timer.unref?.();void tick()
  return ()=>clearInterval(timer)
 })
 // The DSH RC.4/RC.5 documented tool-registration DSL uses a scoped registry.
 // Keep HTTP/UI available if another DSH profile does not provide this service.
 if(typeof ctx.inject==='function')ctx.inject(['tools'],async scope=>{
  try{
   const {defineTool}=await import('@deepseek-ai/dsh-tools')
   scope.tools.register(defineTool({
    name:'jusgo_tms_verify',
    description:'Only on an explicit request for international TMS diagnostics. Run bounded, read-only UAT connection checks in this installed DSH host. Returns redacted status and counts only, never credentials or business IDs. Does not modify tasks or logistics or certify unavailable air/import scenarios.',
    parameters:{},
    output:{schema:{type:'string'},render:(_args,value)=>[{type:'text',text:value}]},
    async execute(_args,exec){
     exec.signal.throwIfAborted()
     const {result}=await handle({id:1,method:'tools/call',params:{name:'tms_verify',arguments:{}}},exec.signal)
     exec.signal.throwIfAborted()
     if(result.isError)throw Error('本机业务诊断未成功')
     return JSON.stringify(result.structuredContent)
    }
   }))
   agentToolReady=Boolean(scope.tools.get('jusgo_tms_verify'))
   scope.effect(()=>()=>{agentToolReady=false})
  }catch{agentToolReady=false}
 })

 ctx.connection.fetch.register({path:'/api/jusgo.v9',methods:['POST'],requestBody:'buffered',async fetch(req){
  if(req.method!=='POST'||req.headers.get('x-jusgo-v9')!=='1')return new Response(null,{status:403})
  try{
   const p=await req.json()
   if(['host_auth_status','host_auth_update','host_auth_disconnect'].includes(p.name))return Response.json({structuredContent:authAction(p.name,p.arguments)})
   if(['host_booking_review','host_booking_commit'].includes(p.name))return Response.json({structuredContent:await bookingAction(p.name,p.arguments)})
   if(p.name==='host_booking_watch')return Response.json({structuredContent:await watchAction(p.arguments||{})})
   if(p.name==='host_verify'){
    const report=await hostVerify(ctx.llm,p.arguments)
    report.checks.push({name:'DSH Agent 自动诊断工具',status:agentToolReady?'pass':'blocked',reason:agentToolReady?'宿主工具注册成功，尚未证明 Agent 已实际调用':'当前宿主尚未确认工具注册'})
    return Response.json({structuredContent:report})
   }
   if(p.name==='host_chat')return Response.json({structuredContent:await answer(ctx.llm,p.arguments)})
   return Response.json((await handle({id:1,method:'tools/call',params:p})).result)
  }catch(e){return Response.json({isError:true,content:[{type:'text',text:/^(仅允许|模型|问题或|未配置|UAT|请|无法|API Key|连接描述)/.test(e.message)?e.message:'调用失败，请检查 DSH 当前模型、授权或网络'}]})}
 }})
}
