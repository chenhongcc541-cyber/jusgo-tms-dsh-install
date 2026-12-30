import {handle,authAction} from './local.mjs'
import {answer} from './host.mjs'
export const name='jusgo-v9-dsh'
export const inject=['connection','llm']
export function apply(ctx){
 ctx.connection.fetch.register({path:'/api/jusgo.v9',methods:['POST'],requestBody:'buffered',async fetch(req){
 if(req.method!=='POST'||req.headers.get('x-jusgo-v9')!=='1')return new Response(null,{status:403})
 try{
 const p=await req.json()
 if(['host_auth_status','host_auth_update','host_auth_disconnect'].includes(p.name))return Response.json({structuredContent:authAction(p.name,p.arguments)})
 if(p.name==='host_chat')return Response.json({structuredContent:await answer(ctx.llm,p.arguments)})
 if(p.name==='tms_plan'&&p.arguments?.operation==='quote')throw Error()
 return Response.json((await handle({id:1,method:'tools/call',params:p})).result)
 }catch{return Response.json({isError:true,content:[{type:'text',text:'请检查授权、模型和网络配置'}]})}
 }})
}
